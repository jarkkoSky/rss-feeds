import { decodeHtml, fetchText } from "./fetch.ts";
import type { Product } from "./rss.ts";

export const SHOP = "https://www.kaksikitaraa.com";

export interface Entry {
  id: string;
  added?: number;
}

/** Every product in the shop's sitemap, which lists them in the order they were added. */
export async function listProducts(): Promise<Entry[]> {
  const files = [...((await fetchText(`${SHOP}/sitemap.xml`)) ?? "").matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((match) => decodeHtml(match[1]!))
    .filter((url) => url.startsWith(`${SHOP}/fi-sitemap-products.xml`));
  const entries: Entry[] = [];
  for (const file of files) {
    const xml = await fetchText(file);
    if (xml === null) throw new Error(`${file} was not found`);
    for (const [, url, added] of xml.matchAll(/<loc>([^<]+)<\/loc>(?:<lastmod>([^<]+))?/g))
      if (url!.startsWith(`${SHOP}/tuote/`))
        entries.push({ id: url!.slice(`${SHOP}/tuote/`.length), added: Date.parse(added ?? "") || undefined });
  }
  if (entries.length === 0) throw new Error("No products found. The shop's site may have changed.");
  return entries;
}

/** Null when the product is already gone. */
export async function loadProduct({ id, added }: Entry): Promise<Product | null> {
  const html = await fetchText(`${SHOP}/tuote/${id}`);
  return html === null ? null : { ...parseProduct(id, html), added };
}

export function parseProduct(id: string, html: string): Product {
  const url = `${SHOP}/tuote/${id}`;
  const heading = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
  if (!heading) throw new Error(`No product name on ${url}`);
  const meta = (property: string) =>
    decodeHtml(new RegExp(`<meta property="${property}" content="([^"]*)"`).exec(html)?.[1] ?? "");
  const amount = Number(meta("product:price:amount"));
  // The categories come from the breadcrumbs, which are above the product name.
  const crumbs = html.slice(Math.max(0, html.indexOf('class="breadcrumbs"')), heading.index);
  return {
    title: decodeHtml(heading[1]!.replace(/<[^>]+>/g, "")),
    url,
    description: meta("og:description"),
    price: amount > 0 ? Math.round(amount) : null,
    image: meta("og:image").replace(/\?.*$/, "?w=280&h=280") || null,
    sections: [...crumbs.matchAll(/href="\/tuoteryhma\/([^"?]+)"/g)].map((match) => match[1]!),
  };
}
