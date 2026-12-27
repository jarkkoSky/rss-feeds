import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { FEEDS, type Option, readFilters, titleFor } from "../src/filters.ts";
import { checkShop } from "../src/kaksikitaraa.ts";
import { buildPage } from "../src/page.ts";
import { answer, type Env } from "../src/worker.ts";

function fakeStore(value: string | null = null) {
  const store = {
    value,
    writes: 0,
    get: async (_key: string, type?: string) => (type === "json" && store.value ? JSON.parse(store.value) : store.value),
    put: async (_key: string, value: string) => {
      store.value = value;
      store.writes++;
    },
  };
  return { store, STORE: store as unknown as Env["STORE"] };
}

const get = (path: string, env = fakeStore(), method = "GET") => answer({ method, url: `https://feeds.test${path}` }, env);

test("reads filters, and says what is wrong with them", () => {
  const read = (search: string) => readFilters(FEEDS.mnet, search);
  assert.deepEqual(read(""), {});
  assert.deepEqual(read("?category=10&province=P%C3%A4ij%C3%A4t-H%C3%A4me&type=sell"),
    { category: "10", province: "Päijät-Häme", type: "sell" });
  // As copied from Tori: its own encoding, and its values for "everything".
  assert.deepEqual(read("?category=0&location=all&province=P%E4ij%E4t-H%E4me&type=all"), { province: "Päijät-Häme" });
  assert.throws(() => read("?category=999"), /"999" is not a value of "category"/);
  assert.throws(() => read("?categry=10"), /no parameter "categry"/);
  assert.throws(() => read("?type=sell&type=buy"), /only once/);
  assert.throws(() => read("?province=Uusimaa&location=suomi"), /cannot be used together/);
  assert.equal(titleFor(FEEDS.mnet, read("?type=sell&category=10")), "Muusikoiden.net Tori: Sähkökitarat › 7+-kieliset, Myydään");
});

test("the page lists every parameter and value, and its examples work", () => {
  const page = buildPage();
  const check = ({ value, parts = [] }: Option) => {
    assert.ok(page.includes(`<li><code>${value}</code>`), value);
    assert.ok(page.includes(`<option value="${value}">`), value);
    parts.forEach(check);
  };
  assert.doesNotMatch(page, /mnet|muusikoiden/i); // Unlisted.
  for (const [site, feed] of Object.entries(FEEDS)) {
    for (const { query } of feed.examples) readFilters(feed, query);
    if (feed.unlisted) continue;
    assert.ok(page.includes(`<form action="/sites/${site}/rss">`));
    for (const filter of feed.filters) {
      assert.ok(page.includes(`<td><code>${filter.name}</code></td>`));
      filter.options.forEach(check);
    }
  }
});

const product = (id: string, section: string) =>
  [id, { title: id, url: `https://shop.test/${id}`, description: "", price: 1, image: null, sections: [section] }];

test("serves the shop's feed from the store", async () => {
  const env = fakeStore(JSON.stringify([product("tele", "sahkokitarat"), ["gone", null], product("p-bass", "bassot")]));
  const res = await get("/sites/kaksikitaraa/rss", env);
  assert.equal(res.headers.get("Content-Type"), "application/rss+xml; charset=utf-8");
  assert.equal((await res.text()).split("<item>").length, 3);
  const basses = await (await get("/sites/kaksikitaraa/rss?category=bassot", env)).text();
  assert.ok(basses.includes("<title>Kaksi Kitaraa: Bassot</title>") && basses.includes("p-bass") && !basses.includes("tele"));
});

test("answers with an error, never an empty feed, when something is wrong", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async () => new Response("<title>Tarkistetaan selainta</title>"));
  const mnet = await get("/sites/mnet/rss?category=10");
  assert.equal(mnet.status, 503);
  assert.ok(mnet.headers.get("Retry-After"));
  assert.equal((await get("/sites/kaksikitaraa/rss")).status, 503); // Before the first run.
  assert.equal((await get("/sites/mnet/rss?category=999")).status, 400);
  assert.equal((await get("/sites/toString/rss")).status, 404);
  assert.equal((await get("/sites/mnet")).status, 404);
  assert.equal((await get("/", undefined, "POST")).status, 405);
  assert.equal((await get("/")).status, 200);
});

/** A shop with these products, the oldest first. Answers with the products whose pages were read. */
function fakeShop(t: TestContext, ids: string[], broken: string[] = []) {
  const read: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const { pathname } = new URL(url);
    if (pathname === "/sitemap.xml") return new Response("<loc>https://www.kaksikitaraa.com/fi-sitemap-products.xml</loc>");
    if (pathname === "/fi-sitemap-products.xml")
      return new Response(ids.map((id) => `<loc>https://www.kaksikitaraa.com/tuote/${id}</loc>`).join(""));
    const id = pathname.slice("/tuote/".length);
    read.push(id);
    return new Response(broken.includes(id) ? "" : `<h1>${id}</h1> and more`);
  });
  return read;
}

const stored = (value: string | null) => (JSON.parse(value!) as [string][]).map(([id]) => id);

test("reads a few new products a run, the newest first, each once", async (t) => {
  const { store, STORE } = fakeStore();
  const ids = ["a", "b", "c", "d", "e"];
  const read = fakeShop(t, ids);
  await checkShop(STORE);
  assert.deepEqual(read, ["e", "d", "c"]);
  await checkShop(STORE);
  assert.deepEqual(read, ["e", "d", "c", "b", "a"]);
  assert.equal(store.writes, 2);
  await checkShop(STORE);
  assert.equal(read.length, 5);
  assert.equal(store.writes, 2);
  ids.push("f");
  ids.shift();
  await checkShop(STORE);
  assert.deepEqual(stored(store.value), ["f", "e", "d", "c", "b"]);
});

test("a product that cannot be read does not hold back the others", async (t) => {
  const { store, STORE } = fakeStore();
  fakeShop(t, ["a", "b", "c"], ["b"]);
  await assert.rejects(checkShop(STORE), /No product name/);
  assert.deepEqual(stored(store.value), ["c", "a"]);
});
