import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { FEEDS, readFilters, titleFor } from "../src/filters.ts";
import { checkShop, knownProducts } from "../src/kaksikitaraa.ts";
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
  const feed = FEEDS.kaksikitaraa;
  const read = (search: string) => readFilters(feed, search);
  assert.deepEqual(read(""), {});
  assert.deepEqual(read("?category="), {});
  assert.deepEqual(read("?category=bassot"), { category: "bassot" });
  assert.throws(() => read("?category=999"), /"999" is not a value of "category"/);
  assert.throws(() => read("?categry=bassot"), /no parameter "categry"/);
  assert.throws(() => read("?category=bassot&category=kielet"), /only once/);
  assert.equal(titleFor(feed, read("?category=bassot")), "Kaksi Kitaraa: Bassot");
});

test("the page lists every parameter and value, and its examples work", () => {
  const page = buildPage();
  for (const [site, feed] of Object.entries(FEEDS)) {
    assert.ok(page.includes(`<form action="/sites/${site}/rss">`));
    for (const { name, options } of feed.filters) {
      assert.ok(page.includes(`<td><code>${name}</code></td>`));
      for (const { value } of options) {
        assert.ok(page.includes(`<li><code>${value}</code>`), value);
        assert.ok(page.includes(`<option value="${value}">`), value);
      }
    }
    for (const { query } of feed.examples) readFilters(feed, query);
  }
});

const product = (id: string, section: string) =>
  [id, { title: id, url: `https://shop.test/${id}`, description: "", price: 1, sections: [section] }];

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
  const early = await get("/sites/kaksikitaraa/rss"); // Before the first run.
  assert.equal(early.status, 503);
  assert.ok(early.headers.get("Retry-After"));
  assert.equal((await get("/sites/kaksikitaraa/rss?category=999")).status, 400);
  assert.equal((await get("/sites/toString/rss")).status, 404);
  assert.equal((await get("/sites/kaksikitaraa")).status, 404);
  assert.equal((await get("/", undefined, "POST")).status, 405);
  assert.equal((await get("/")).status, 200);
});

/** A shop with these products, the oldest first. Answers with the products whose pages were read. */
function fakeShop(t: TestContext, ids: string[], pages: Record<string, () => Response> = {}) {
  const read: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const { pathname } = new URL(url);
    if (pathname === "/sitemap.xml") return new Response("<loc>https://www.kaksikitaraa.com/fi-sitemap-products.xml</loc>");
    if (pathname === "/fi-sitemap-products.xml")
      return new Response(ids.map((id) => `<loc>https://www.kaksikitaraa.com/tuote/${id}</loc>`).join(""));
    const id = pathname.slice("/tuote/".length);
    read.push(id);
    return pages[id]?.() ?? at(url, `<ul class="breadcrumbs"></ul><h1>${id}</h1> and more`);
  });
  return read;
}

/** An answer that came from this address, which a made-up Response does not have. */
const at = (url: string, body: string) => Object.defineProperty(new Response(body), "url", { value: url });

const broken = () => new Response("", { status: 500 });
const missing = () => new Response("", { status: 404 });

/** The products in the store that have been read. */
const stored = (value: string | null) =>
  (JSON.parse(value!) as [string, unknown][]).filter(([, state]) => typeof state === "object").map(([id]) => id);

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

test("products that cannot be read do not hold back the others", async (t) => {
  const { store, STORE } = fakeStore();
  const read = fakeShop(t, ["a", "b", "c", "d", "e"], { c: broken, d: broken, e: broken });
  await assert.rejects(checkShop(STORE), /answered 500/);
  assert.equal(await knownProducts(STORE), null); // Not an empty feed.
  await assert.rejects(checkShop(STORE), /answered 500/);
  assert.deepEqual(read, ["e", "d", "c", "b", "a", "e"]);
  assert.deepEqual(stored(store.value), ["b", "a"]);
});

test("tries a missing page again, but not for ever", async (t) => {
  const { store, STORE } = fakeStore(JSON.stringify([["late", null]])); // As stored before tries were counted.
  const pages: Record<string, () => Response> = { late: missing, gone: missing };
  const read = fakeShop(t, ["gone", "late"], pages);
  await checkShop(STORE);
  assert.deepEqual(stored(store.value), []);
  delete pages.late;
  for (let run = 0; run < 30; run++) await checkShop(STORE);
  assert.deepEqual(stored(store.value), ["late"]);
  assert.equal(read.filter((id) => id === "late").length, 2);
  assert.equal(read.filter((id) => id === "gone").length, 24);
});

test("never gives up on a page that fails, as the shop may recover", async (t) => {
  const { store, STORE } = fakeStore();
  const pages: Record<string, () => Response> = { a: broken };
  fakeShop(t, ["a"], pages);
  for (let run = 0; run < 30; run++) await assert.rejects(checkShop(STORE), /answered 500/);
  delete pages.a;
  await checkShop(STORE);
  assert.deepEqual(stored(store.value), ["a"]);
});

test("does not take the page that a removed product leads to as the product", async (t) => {
  const { store, STORE } = fakeStore();
  fakeShop(t, ["a", "b"], { b: () => at("https://www.kaksikitaraa.com/tuoteryhma/bassot", "<h1>Bassot</h1>") });
  await checkShop(STORE);
  assert.deepEqual(stored(store.value), ["a"]);
});
