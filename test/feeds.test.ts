import assert from "node:assert/strict";
import { test } from "node:test";
import { listProducts, parseProduct } from "../src/kaksikitaraa.ts";
import { buildPage } from "../src/page.ts";
import { buildFeed, type Product } from "../src/rss.ts";

// Cut down from a real product page, 2026-12-27.
const PAGE = `<head>
  <meta property="og:description" content="Siistikuntoinen &amp; kevytsoittoinen kitara.">
  <meta property="og:image" content="https://images.finqu.com/fb5a/img_9644.JPG?w=1200&h=630">
  <meta property="product:price:amount" content="466">
</head><body><a href="/tuoteryhma/bassot">Bassot</a>
<ul class="breadcrumbs"><li><a href="/tuoteryhma/sahkokitarat" class="item-link">S</a></li></ul><h1 class="product-title">
      Squier X-series White Heat Black (k&auml;ytetty)
  </h1><a href="/tuoteryhma/kielet">Kielet</a>`;

test("reads a product page", () => {
  assert.deepEqual(parseProduct("squier-x-series", PAGE), {
    title: "Squier X-series White Heat Black (käytetty)",
    url: "https://www.kaksikitaraa.com/tuote/squier-x-series",
    description: "Siistikuntoinen & kevytsoittoinen kitara.",
    price: 466,
    image: "https://images.finqu.com/fb5a/img_9644.JPG?w=280&h=280",
    sections: ["sahkokitarat"],
  });
  assert.throws(() => parseProduct("x", "<html></html>"), /No product name/);
});

test("lists products from every product sitemap, and nothing else", async (t) => {
  const pages: Record<string, string> = {
    "/sitemap.xml": `<loc>https://www.kaksikitaraa.com/fi-sitemap-products.xml</loc>
      <loc>https://www.kaksikitaraa.com/fi-sitemap-products.xml?offset=500</loc>
      <loc>https://www.kaksikitaraa.com/fi-sitemap-pages.xml</loc>`,
    "/fi-sitemap-products.xml": "<loc>https://www.kaksikitaraa.com/tuote/lahjakortti</loc>",
    "/fi-sitemap-products.xml?offset=500":
      "<loc>https://www.kaksikitaraa.com/tuote/uusi-kitara</loc><lastmod>2026-12-26T15:08:49+00:00</lastmod>",
  };
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const page = pages[url.replace("https://www.kaksikitaraa.com", "")];
    return new Response(page, { status: page ? 200 : 500 });
  });
  assert.deepEqual(await listProducts(), [
    { id: "lahjakortti", added: undefined },
    { id: "uusi-kitara", added: Date.UTC(2026, 11, 26, 15, 8, 49) },
  ]);
});

test("writes products as feed items, with markup escaped", () => {
  const product: Product = {
    title: 'Amp <1x12"> & cover', description: "Loud & clear", price: 520, url: "https://shop.test/tuote/amp",
    image: "https://img.test/a.jpg?w=1&h=1", sections: [], added: Date.UTC(2026, 11, 26, 15, 8, 49),
  };
  const xml = buildFeed({ title: "New & used", link: "https://shop.test/", language: "fi" },
    [product, { ...product, price: null, image: null, added: undefined }]);
  const [head, first, second] = xml.split("<item>");
  assert.ok(head!.includes("<title>New &amp; used</title>"));
  assert.ok(first!.includes("<title>Amp &lt;1x12&quot;&gt; &amp; cover · 520 €</title>"));
  assert.ok(first!.includes('<guid isPermaLink="true">https://shop.test/tuote/amp</guid>'));
  assert.ok(first!.includes("<pubDate>Sat, 26 Dec 2026 15:08:49 GMT</pubDate>"));
  assert.ok(first!.includes("&lt;p&gt;Loud &amp;amp; clear&lt;/p&gt;"));
  assert.doesNotMatch(second!, /€|pubDate|img/);
});

test("lists the feeds on a page", () => {
  const page = buildPage([{ file: "a.xml", title: "New & used" }]);
  assert.ok(page.includes('<li><a href="a.xml">New &amp; used</a></li>'));
  assert.ok(page.includes('title="New &amp; used" href="a.xml">'));
});
