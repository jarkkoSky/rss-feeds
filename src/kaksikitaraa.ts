import type { KVNamespace } from "@cloudflare/workers-types";
import { decodeHtml, fetchPage, textUntil } from "./fetch.ts";
import type { Item } from "./rss.ts";

export const SHOP = "https://www.kaksikitaraa.com";

/** What a product page's address starts with, before the product's id. */
const PRODUCT = `${SHOP}/tuote/`;

/** How many of the newest products to know. */
const KNOWN = 30;

/** How many product pages to read in one run. A free Worker gets 10 ms of CPU time for it. */
const PER_RUN = 3;

/** Where the products are kept. */
const KEY = "products";

export interface Product extends Item {
  /** The shop's own categories that it is in. */
  sections: string[];
}

/** By id, the newest first; null for a product that was already gone. */
type Known = [id: string, product: Product | null][];

/** The products read so far, the newest first, or null before the first run. */
export async function knownProducts(store: KVNamespace): Promise<Product[] | null> {
  const known = await store.get<Known>(KEY, "json");
  return known && known.flatMap(([, product]) => product ?? []);
}

/** Reads what is new in the shop. Each product's page is read only once. */
export async function checkShop(store: KVNamespace): Promise<void> {
  const before = await store.get(KEY);
  const known = new Map(JSON.parse(before ?? "[]") as Known);
  const kept: Known = [];
  const errors: unknown[] = [];
  let left = PER_RUN;
  for (const entry of await listNewest(KNOWN)) {
    const product = known.get(entry.id);
    if (product !== undefined) kept.push([entry.id, product]);
    else if (left-- > 0)
      try {
        kept.push([entry.id, await loadProduct(entry)]);
      } catch (error) {
        errors.push(error); // It is tried again on the next run, and must not hold back the others.
      }
  }
  const after = JSON.stringify(kept);
  if (kept.length && after !== before) await store.put(KEY, after);
  if (errors.length) throw new AggregateError(errors, `Could not read: ${errors.join("; ")}`);
}

export interface Entry {
  id: string;
  added?: number;
}

/**
 * The newest products in the shop's sitemap, the newest first. It lists them in the order they
 * were added, in several files, so these are read from the last one, and only as many as needed.
 */
export async function listNewest(count: number): Promise<Entry[]> {
  const files = [...(await fetchText(`${SHOP}/sitemap.xml`)).matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((match) => decodeHtml(match[1]!))
    .filter((url) => url.startsWith(`${SHOP}/fi-sitemap-products.xml`));
  const entries: Entry[] = [];
  for (const file of files.reverse()) {
    const inFile: Entry[] = [];
    for (const [, url, added] of (await fetchText(file)).matchAll(/<loc>([^<]+)<\/loc>(?:<lastmod>([^<]+))?/g))
      if (url!.startsWith(PRODUCT))
        inFile.push({ id: url!.slice(PRODUCT.length), added: Date.parse(added ?? "") || undefined });
    entries.push(...inFile.reverse());
    if (entries.length >= count) break;
  }
  if (entries.length === 0) throw new Error("No products found. The shop's site may have changed.");
  return entries.slice(0, count);
}

async function fetchText(url: string): Promise<string> {
  const res = await fetchPage(url);
  if (!res) throw new Error(`${url} was not found`);
  return res.text();
}

/** Null when the product is already gone. */
async function loadProduct({ id, added }: Entry): Promise<Product | null> {
  const res = await fetchPage(PRODUCT + id);
  return res && { ...parseProduct(id, await textUntil(res, "</h1>")), added };
}

export function parseProduct(id: string, html: string): Product {
  const url = PRODUCT + id;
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
    sections: [...crumbs.matchAll(/href="\/tuoteryhma\/([^"?]+)"/g)].map((match) => match[1]!),
  };
}
