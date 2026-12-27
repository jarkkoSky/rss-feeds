import { expect, it } from "vitest";
import { buildFeed, type Product } from "../scripts/rss.ts";

const product: Product = {
  id: "amp", title: 'Amp <1x12"> & cover', description: "Loud & clear", price: 520, kind: "sell", condition: "used",
  location: "Tampere", url: "https://shop.test/tuote/amp", image: "https://img.test/a.jpg?w=1&h=1", category: null,
  section: null, added: Date.UTC(2026, 11, 26, 15, 8, 49),
};

it("writes products as feed items, with markup escaped", () => {
  const xml = buildFeed("New & used", [product, { ...product, price: null, image: null, added: undefined }]);
  expect(xml).toContain("<title>New &amp; used</title>");
  const [, first, second] = xml.split("<item>");
  expect(first).toContain("<title>Amp &lt;1x12&quot;&gt; &amp; cover · 520 €</title>");
  expect(first).toContain('<guid isPermaLink="true">https://shop.test/tuote/amp</guid>');
  expect(first).toContain("<pubDate>Sat, 26 Dec 2026 15:08:49 GMT</pubDate>");
  expect(first).toContain("&lt;p&gt;Loud &amp;amp; clear&lt;/p&gt;");
  expect(second).not.toMatch(/€|pubDate|img/);
});
