import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { parseWatch } from "../worker/api.ts";
import { checkSource } from "../worker/check.ts";
import { browse, listHits, saveWatch } from "../worker/db.ts";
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
  id, title, price, description: "", kind: "sell", condition: "used", location: "", url: `https://x.test/${id}`, image: null, category: null, section: null,
});

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ persist: false });
  env = { DB: proxy.env.DB, PASSWORD: "x" };
  for (const file of readdirSync("migrations").sort())
    for (const sql of readFileSync(`migrations/${file}`, "utf8").replace(/--.*$/gm, "").split(";"))
      if (sql.trim()) await env.DB.prepare(sql).run();
});
afterAll(() => proxy.dispose());

beforeEach(async () => {
  for (const table of ["matches", "items", "seen", "watches", "subscriptions", "source_state", "settings"])
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  await env.DB.prepare("INSERT INTO subscriptions VALUES ('https://push.test/phone', ?, ?, 0)")
    .bind(phoneKey.toString("base64url"), auth.toString("base64url")).run();
  await saveOrigin(env.DB, "https://app.test");
  listings = [];
  sent = [];
  pushStatus = 201;
  READERS.kaksikitaraa = {
    perRun: 3,
    complete: true,
    catalog: { sections: [{ path: "all", category: "other" }], every: 0, read: async () => ({ entries: [], more: false }) },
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

it("sweeps a shop's sections once a day, one page per run, and hides what is gone", async () => {
  const pages: string[] = [];
  const entry = (id: string, price: number, available = true) => ({ ...listing(id, `Item ${id}`, price), available });
  listings = [listing("1", "Item 1"), listing("2", "Item 2"), listing("3", "Item 3"), listing("4", "Item 4")];
  READERS.kaksikitaraa.catalog = {
    every: 24 * 60 * MINUTE,
    sections: [{ path: "guitars", category: "electric" }, { path: "left", category: "other" }],
    read: async (path, page) => {
      pages.push(`${path} ${page}`);
      if (path === "left") return { entries: [entry("1", 90)], more: false };
      return page === 1 ? { entries: [entry("1", 100), entry("2", 200, false)], more: true } : { entries: [entry("3", 300)], more: false };
    },
  };
  for (let n = 0; n < 8; n++) await run(n * 10);
  expect(pages).toEqual(["guitars 1", "guitars 2", "left 1"]);
  const shown = async () => (await browse(env.DB, { category: "electric" })).items.map((item) => [item.id, item.price]);
  expect(await shown()).toEqual(expect.arrayContaining([["1", 90], ["3", 300]]));
  expect(await shown()).toHaveLength(2); // 2 is sold out; 4 has no category yet.

  listings = listings.slice(1);
  await run(100);
  expect(await shown()).toEqual([["3", 300]]);
  await run(24 * 60 + 10);
  expect(pages).toHaveLength(4);
  expect(sent).toHaveLength(0);
});

it("learns categories from a list, hides sold ads and does not announce renewed ones", async () => {
  await saveWatch(env.DB, parseWatch({ keywords: "amp" }));
  const at = (minutes: number) => start + minutes * MINUTE;
  const old = { ...listing("old", "Old amp"), changed: at(-5000), available: true };
  const recent = { ...listing("recent", "Recent amp"), changed: at(-100), available: true };
  let feed = [old, recent];
  READERS.kaksikitaraa.complete = false;
  READERS.kaksikitaraa.catalog = {
    every: 0,
    sections: [{ path: "40", category: "amps" }],
    read: async () => ({ entries: feed, more: false, covers: { from: at(-200), to: Infinity } }),
  };
  listings = [listing("recent", "Recent amp")];
  await run(0);
  const shown = async () => (await browse(env.DB, { category: "amps" })).items.map((item) => item.id).sort();
  expect(await shown()).toEqual(["old", "recent"]);

  feed = []; // "recent" was sold; "old" is from before what the page covers, so its absence says nothing.
  await run(10);
  expect(await shown()).toEqual(["old"]);
  listings = [listing("old", "Old amp"), listing("new", "New amp")];
  await run(20);
  expect(sent.map((_, n) => notice(n).title)).toEqual(["New amp · 500 €"]);
});

it("reads several small sections in one run, and files a moved ad under its new section", async () => {
  const pages: string[] = [];
  let home = "a";
  const ad = { ...listing("1", "Amp"), changed: start - 5 * 60 * MINUTE, available: true };
  READERS.kaksikitaraa.complete = false;
  READERS.kaksikitaraa.catalog = {
    every: 0,
    enough: 2,
    sections: ["a", "b", "c"].map((path) => ({ path, category: "amps" as const })),
    read: async (path) => {
      pages.push(path);
      const entries = path === home ? [ad] : path === "c" ? [{ ...ad, id: "2" }, { ...ad, id: "3" }] : [];
      return { entries, more: false, covers: { from: 0, to: Infinity } };
    },
  };
  listings = [listing("9", "Something")];
  await run(0);
  expect(pages).toEqual(["a", "b", "c"]);
  expect((await browse(env.DB, { section: "a" })).items).toHaveLength(1);
  home = "b";
  await run(10);
  expect((await browse(env.DB, { section: "a" })).items).toHaveLength(0);
  expect((await browse(env.DB, { section: "b" })).items).toHaveLength(1);
});

it("browses by site, category and words, page by page", async () => {
  await run(0);
  READERS.kaksikitaraa.perRun = 200;
  listings = Array.from({ length: 60 }, (_, n) => ({ ...listing(`${n}`, `Amp ${n} 100%`), category: n % 2 ? "amps" as const : null }));
  await run(10);
  const first = await browse(env.DB, { search: "amp 100%" });
  const second = await browse(env.DB, { search: "amp 100%", after: first.next! });
  expect(new Set([...first.items, ...second.items].map((item) => item.id)).size).toBe(60);
  expect(second.next).toBeNull();
  expect((await browse(env.DB, { category: "amps", source: "kaksikitaraa" })).items).toHaveLength(30);
  expect((await browse(env.DB, { source: "muusikoiden" })).items).toHaveLength(0);
});

it("hides an ad only when the page that should have it does not", async () => {
  const ad = (id: string, age: number) => ({ ...listing(id, `Amp ${id}`), changed: start - age * 60 * MINUTE, available: true });
  let pages = [[ad("1", 10), ad("2", 20)], [ad("3", 30), ad("4", 40)]];
  READERS.kaksikitaraa.complete = false;
  READERS.kaksikitaraa.catalog = {
    every: 0,
    sections: [{ path: "a", category: "amps" }],
    read: async (_path, page) => {
      const entries = pages[page - 1]!;
      return {
        entries,
        more: page < pages.length,
        covers: { from: page < pages.length ? entries.at(-1)!.changed : 0, to: page === 1 ? Infinity : entries[0]!.changed },
      };
    },
  };
  listings = [listing("9", "Something")];
  const shown = async () => (await browse(env.DB, { section: "a" })).items.map((item) => item.id);
  await run(0);
  await run(10);
  expect(await shown()).toEqual(["1", "2", "3", "4"]);

  // 1 was sold and 4 renewed, which moves it to the top.
  pages = [[ad("4", 5), ad("2", 20)], [ad("3", 30)]];
  await run(20);
  expect(await shown()).toEqual(["4", "2", "3"]);
  await run(30);
  expect(await shown()).toEqual(["4", "2", "3"]);
});

it("alerts for a subcategory without any search words", async () => {
  expect(() => parseWatch({})).toThrow("search word");
  const watch = await saveWatch(env.DB, parseWatch({ section: "10", category: "bass" }));
  expect(watch).toMatchObject({ name: "7+-kieliset", category: "electric", section: "10" });
  listings = [listing("0", "Something")];
  await run(0);
  listings = [
    { ...listing("1", "Seven strings"), category: "electric", section: "10" },
    { ...listing("2", "Six strings"), category: "electric", section: "12" },
    listing("3", "Not known yet"),
  ];
  await run(10);
  expect(sent.map((_, n) => notice(n).title)).toEqual(["Seven strings · 500 €"]);
});
