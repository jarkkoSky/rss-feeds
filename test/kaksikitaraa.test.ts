import { afterEach, expect, it, vi } from "vitest";
import { kaksiKitaraa, parseProduct, parseSection } from "../worker/sources/kaksikitaraa.ts";

// Cut down from a real product page and sitemap, 2026-12-27.
const PAGE = `<head>
  <meta property="og:description" content="Siistikuntoinen &amp; kevytsoittoinen kitara.">
  <meta property="og:image" content="https://images.finqu.com/fb5a/img_9644.JPG?w=1200&h=630">
  <meta property="og:title" content="Squier X-series White Heat Black">
  <meta property="product:price:amount" content="466">
</head><body><a href="/tuoteryhma/bassot">Bassot</a>
<ul class="breadcrumbs"><li><a href="/tuoteryhma/sahkokitarat" class="item-link">S</a></li></ul><h1 class="product-title">
      Squier X-series White Heat Black (k&auml;ytetty)
  </h1>`;

afterEach(() => vi.unstubAllGlobals());

it("reads a product page", () => {
  expect(parseProduct("squier-x-series", PAGE)).toEqual({
    id: "squier-x-series",
    title: "Squier X-series White Heat Black (käytetty)",
    description: "Siistikuntoinen & kevytsoittoinen kitara.",
    price: 466,
    kind: "sell",
    condition: "used",
    location: "Tampere",
    url: "https://www.kaksikitaraa.com/tuote/squier-x-series",
    image: "https://images.finqu.com/fb5a/img_9644.JPG?w=280&h=280",
    category: "electric",
    section: "sahkokitarat",
  });
  expect(() => parseProduct("x", "<html></html>")).toThrow("No product name");
});

it("lists products from every product sitemap, and nothing else", async () => {
  const pages: Record<string, string> = {
    "/sitemap.xml": `<sitemap><loc>https://www.kaksikitaraa.com/fi-sitemap-products.xml</loc></sitemap>
      <sitemap><loc>https://www.kaksikitaraa.com/fi-sitemap-products.xml?offset=500</loc></sitemap>
      <sitemap><loc>https://www.kaksikitaraa.com/fi-sitemap-pages.xml</loc></sitemap>`,
    "/fi-sitemap-products.xml": "<url><loc>https://www.kaksikitaraa.com/tuote/lahjakortti</loc></url>",
    "/fi-sitemap-products.xml?offset=500": "<url><loc>https://www.kaksikitaraa.com/tuote/uusi-kitara</loc></url>",
  };
  vi.stubGlobal("fetch", async (url: string) => {
    const { pathname, search } = new URL(url);
    return new Response(pages[pathname + search], { status: pathname + search in pages ? 200 : 500 });
  });
  expect((await kaksiKitaraa.latest()).map((entry) => entry.id)).toEqual(["lahjakortti", "uusi-kitara"]);
});

it("reads a category page", () => {
  const card = (id: string, name: string, price: string, badge = "") => `<div class="product-card-grid-item x">${badge}
    <a href="/tuote/${id}?category=bassot"><img data-src="https://images.finqu.com/${id}.jpg?w=280&h=280"></a>
    <h3 class="product-name-text text-truncate">${name}</h3><span class="text-price">${price}</span></div>`;
  const sold = '<span class="product-badge-content">Loppunut</span>';
  const page = parseSection(`${card("bongo", "Bongo 4 &amp; laukku (käytetty)", "1 792,00 €")}${card("p-uusi", "P-basso", "99,50 €", sold)}Sivu 1 / 2`);
  expect(page.more).toBe(true);
  expect(page.entries).toMatchObject([
    { id: "bongo", title: "Bongo 4 & laukku (käytetty)", price: 1792, condition: "used", available: true },
    { id: "p-uusi", price: 99, condition: "new", available: false },
  ]);
  expect(parseSection("Sivu 2 / 2").more).toBe(false);
});
