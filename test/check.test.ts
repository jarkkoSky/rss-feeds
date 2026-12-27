import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { parseWatch } from "../worker/api.ts";
import { checkSource } from "../worker/check.ts";
import { listHits, saveWatch } from "../worker/db.ts";
import { saveOrigin } from "../worker/settings.ts";
import type { Env } from "../worker/env.ts";
import { READERS } from "../worker/sources/index.ts";
import type { Listing } from "../shared/types.ts";

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
let listings: Listing[];
let sent: { url: string; headers: Record<string, string>; text: string }[];
let pushStatus: number;
let broken: string;
const phone = createECDH("prime256v1");
const phoneKey = phone.generateKeys();
const auth = randomBytes(16);
const MINUTE = 60_000;
const start = Date.UTC(2026, 11, 1, 12);

/** What the phone does with a push: RFC 8291 decryption. */
function decrypt(body: Uint8Array): string {
  const data = Buffer.from(body);
  const salt = data.subarray(0, 16);
  const senderKey = data.subarray(21, 21 + data[20]!);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), phoneKey, senderKey]);
  const ikm = Buffer.from(hkdfSync("sha256", phone.computeSecret(senderKey), auth, info, 32));
  const key = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12));
  const sealed = data.subarray(21 + data[20]!);
  const decipher = createDecipheriv("aes-128-gcm", key, nonce);
  decipher.setAuthTag(sealed.subarray(-16));
  const plain = Buffer.concat([decipher.update(sealed.subarray(0, -16)), decipher.final()]);
  return plain.subarray(0, plain.lastIndexOf(2)).toString();
}

const listing = (id: string, title: string, price: number | null = 500): Listing => ({
  id, title, price, description: "", kind: "sell", condition: "used", location: "", url: `https://x.test/${id}`, image: null,
});

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ persist: false });
  env = { DB: proxy.env.DB, PASSWORD: "x" };
  for (const sql of readFileSync("migrations/0001_init.sql", "utf8").replace(/--.*$/gm, "").split(";"))
    if (sql.trim()) await env.DB.prepare(sql).run();
});
afterAll(() => proxy.dispose());

beforeEach(async () => {
  for (const table of ["matches", "items", "seen", "watches", "subscriptions", "source_state"])
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  await env.DB.prepare("INSERT INTO subscriptions VALUES ('https://push.test/phone', ?, ?, 0)")
    .bind(phoneKey.toString("base64url"), auth.toString("base64url")).run();
  await saveOrigin(env.DB, "https://app.test");
  listings = [];
  sent = [];
  pushStatus = 201;
  READERS.kaksikitaraa = {
    perRun: 3,
    latest: async () => listings.map((entry) => ({
      id: entry.id,
      load: () => {
        if (entry.id === broken) throw new Error("bad page");
        return entry;
      },
    })),
  };
  broken = "";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string, init: { headers: Record<string, string>; body: Uint8Array }) => {
    sent.push({ url, headers: init.headers, text: decrypt(init.body) });
    return new Response(null, { status: pushStatus });
  });
});

const run = (minutes: number) => checkSource(env, "kaksikitaraa", start + minutes * MINUTE);
const notice = (index = 0) => JSON.parse(sent[index]!.text).notification;

it("stays quiet on the first run, then pushes only new matches, once", async () => {
  await saveWatch(env.DB, parseWatch({ keywords: "telecaster", max_price: 800 }));
  listings = [listing("1", "Old Telecaster")];
  await run(0);
  expect(sent).toHaveLength(0);

  listings = [...listings, listing("2", "Fender Telecaster", 650), listing("3", "Telecaster Custom Shop", 4000)];
  await run(10);
  await run(20);
  expect(sent).toHaveLength(1);
  expect(sent[0]!.headers["content-encoding"]).toBe("aes128gcm");
  expect(notice()).toMatchObject({
    title: "Fender Telecaster · 650 €",
    navigate: "https://app.test/?hit=kaksikitaraa%3A2",
  });
  expect((await listHits(env.DB)).map((hit) => hit.id)).toEqual(["2", "1"]);
});

it("retries a listing it could not read, without holding back the others", async () => {
  await saveWatch(env.DB, parseWatch({ keywords: "amp" }));
  listings = [listing("0", "Something")];
  await run(0);
  listings = [listing("1", "Amp one"), listing("2", "Amp two")];
  broken = "1";
  await run(10);
  expect(notice().title).toContain("Amp two");
  broken = "";
  await run(20);
  expect(notice(1).title).toContain("Amp one");
  expect(sent).toHaveLength(2);
});

it("spreads a large batch over several runs without losing any", async () => {
  await saveWatch(env.DB, parseWatch({ keywords: "amp" }));
  listings = [listing("0", "Something")];
  await run(0);
  listings = Array.from({ length: 7 }, (_, n) => listing(`a${n}`, `Amp ${n}`));
  for (const minutes of [10, 20, 30, 40]) await run(minutes);
  expect(sent.map((_, n) => notice(n).title)).toEqual(["3 new finds", "3 new finds", "Amp 6 · 500 €"]);
});

it("puts several finds in one notification", async () => {
  await saveWatch(env.DB, parseWatch({ keywords: "amp" }));
  listings = [listing("0", "Something")];
  await run(0);
  listings = [1, 2, 3].map((n) => listing(`${n}`, `Amp ${n}`));
  await run(10);
  expect(sent).toHaveLength(1);
  expect(notice().title).toBe("3 new finds");
  expect(notice().body.split("\n")).toHaveLength(3);
});

it("tries again when the push service is down, and forgets devices that are gone", async () => {
  await saveWatch(env.DB, parseWatch({ keywords: "amp" }));
  listings = [listing("0", "Something")];
  await run(0);
  listings = [listing("1", "Amp")];
  pushStatus = 503;
  await run(10);
  pushStatus = 201;
  await run(20);
  await run(30);
  expect(sent).toHaveLength(2);

  pushStatus = 410;
  listings = [listing("2", "Amp")];
  await run(40);
  expect(await env.DB.prepare("SELECT * FROM subscriptions").first()).toBeNull();
});

it("fills a new watch from stored listings without pushing them", async () => {
  listings = [listing("1", "Amp"), listing("2", "Guitar")];
  await run(0);
  const watch = await saveWatch(env.DB, parseWatch({ keywords: "amp" }));
  await run(10);
  expect((await listHits(env.DB)).map((hit) => hit.id)).toEqual(["1"]);
  await saveWatch(env.DB, parseWatch({ keywords: "guitar" }), watch!.id);
  expect((await listHits(env.DB)).map((hit) => hit.id)).toEqual(["2"]);
  expect(sent).toHaveLength(0);
});

it("reports a site that keeps failing, once, and then asks it less often", async () => {
  const latest = vi.spyOn(READERS.kaksikitaraa, "latest");
  for (let n = 0; n < 12; n++) await run(n * 10); // No listings counts as a failure.
  expect(latest).toHaveBeenCalledTimes(6);
  await run(50 + 6 * 60);
  expect(latest).toHaveBeenCalledTimes(7);
  expect(sent).toHaveLength(1);
  expect(notice().title).toBe("Kaksi Kitaraa checks are failing");
});
