import { afterEach, expect, it, vi } from "vitest";
import { kaksiKitaraa, parseProduct } from "../worker/sources/kaksikitaraa.ts";

// Cut down from a real product page and sitemap, 2026-12-27.
const PAGE = `<head>
  <meta property="og:description" content="Siistikuntoinen &amp; kevytsoittoinen kitara.">
  <meta property="og:image" content="https://images.finqu.com/fb5a/img_9644.JPG?w=1200&h=630">
  <meta property="og:title" content="Squier X-series White Heat Black">
  <meta property="product:price:amount" content="466">
</head><body><h1 class="product-title">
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
