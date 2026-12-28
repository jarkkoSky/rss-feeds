import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFeed, escape, type Item } from "../src/rss.ts";
import { listNewest, parseProduct } from "../src/kaksikitaraa.ts";

// Cut down from a real product page, 2026-12-27.
const PAGE = `<head>
  <meta property="og:description" content="Siistikuntoinen &amp; kevytsoittoinen kitara.">
  <meta property="product:price:amount" content="466">
</head><body><a href="/tuoteryhma/bassot">Bassot</a>
<ul class="breadcrumbs"><li><a href="/tuoteryhma/sahkokitarat" class="item-link">S</a></li></ul><h1 class="product-title">
      Squier X-series White Heat Black (k&auml;ytetty)
  </h1><a href="/tuoteryhma/kielet">Kielet</a>`;

test("reads a product page", (t) => {
  assert.deepEqual(parseProduct("squier-x-series", PAGE), {
    title: "Squier X-series White Heat Black (käytetty)",
    url: "https://www.kaksikitaraa.com/tuote/squier-x-series",
    description: "Siistikuntoinen & kevytsoittoinen kitara.",
    price: 466,
    sections: ["sahkokitarat"],
  });
  const logged = t.mock.method(console, "error", () => {});
  assert.deepEqual(parseProduct("x", PAGE.replace("breadcrumbs", "other")).sections, []);
  assert.equal(logged.mock.callCount(), 1);
  assert.throws(() => parseProduct("x", "<html></html>"), /No product name/);
});

test("lists the newest products first, and reads only the product sitemaps it needs", async (t) => {
  const pages: Record<string, string> = {
    "/sitemap.xml": `<loc>https://www.kaksikitaraa.com/fi-sitemap-products.xml</loc>
      <loc>https://www.kaksikitaraa.com/fi-sitemap-products.xml?offset=500</loc>
      <loc>https://www.kaksikitaraa.com/fi-sitemap-pages.xml</loc>`,
    "/fi-sitemap-products.xml": "<loc>https://www.kaksikitaraa.com/tuote/lahjakortti</loc>",
    "/fi-sitemap-products.xml?offset=500":
      "<loc>https://www.kaksikitaraa.com/tuote/uusi-kitara</loc><lastmod>2026-12-26T15:08:49+00:00</lastmod>",
  };
  let read: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const path = url.replace("https://www.kaksikitaraa.com", "");
    read.push(path);
    const page = pages[path];
    return new Response(page, { status: page ? 200 : 500 });
  });
  const newest = { id: "uusi-kitara", added: Date.UTC(2026, 11, 26, 15, 8, 49) };
  assert.deepEqual(await listNewest(2), [newest, { id: "lahjakortti", added: undefined }]);
  read = [];
  assert.deepEqual(await listNewest(1), [newest]);
  assert.deepEqual(read, ["/sitemap.xml", "/fi-sitemap-products.xml?offset=500"]);
});

test("writes products as feed items, with markup escaped", () => {
  const item: Item = {
    title: 'Amp <1x12"> & cover', description: "Loud & clear", price: 520, url: "https://shop.test/tuote/amp",
    added: Date.UTC(2026, 11, 26, 15, 8, 49),
  };
  const xml = buildFeed({ title: "New & used", link: "https://shop.test/", language: "fi" },
    [item, { ...item, price: null, added: undefined }]);
  const [head, first, second] = xml.split("<item>");
  assert.ok(head!.includes("<title>New &amp; used</title>"));
  assert.ok(first!.includes("<title>Amp &lt;1x12&quot;&gt; &amp; cover · 520 €</title>"));
  assert.ok(first!.includes('<guid isPermaLink="true">https://shop.test/tuote/amp</guid>'));
  assert.ok(first!.includes("<pubDate>Sat, 26 Dec 2026 15:08:49 GMT</pubDate>"));
  assert.ok(first!.includes("&lt;p&gt;Loud &amp;amp; clear&lt;/p&gt;"));
  assert.doesNotMatch(second!, /€|pubDate/);
  assert.equal(escape("a\x02b\x1f\n<"), "ab\n&lt;");
});
