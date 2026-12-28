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

/** After how many tries to give up on a page that is missing: a day, if nothing else is new. */
const MAX_TRIES = 24;

/** Where the products are kept. */
const KEY = "products";

export interface Product extends Item {
  /** The shop's own categories that it is in. */
  sections: string[];
}

/**
 * By id, the newest first. A product that has not been read has the number of times that was tried
 * instead, or null if it was found gone before the tries were counted.
 */
type Known = [id: string, state: Product | number | null][];

/** The products read so far, the newest first, or null before there are any. */
export async function knownProducts(store: KVNamespace): Promise<Product[] | null> {
  const known = await store.get<Known>(KEY, "json");
  const products = known?.flatMap(([, state]) => (state && typeof state === "object" ? state : []));
  return products?.length ? products : null;
}

/** Reads what is new in the shop. A product's page is not read again after it has been read once. */
export async function checkShop(store: KVNamespace): Promise<void> {
  const before = await store.get(KEY);
  const known = new Map(JSON.parse(before ?? "[]") as Known);
  const newest = await listNewest(KNOWN);
  const states = new Map(newest.map(({ id }) => [id, known.get(id) ?? 0]));
  // The least tried go first, so that pages that cannot be read do not hold back the others.
  const unread = newest
    .flatMap((entry) => {
      const tries = states.get(entry.id);
      return typeof tries === "number" && tries < MAX_TRIES ? { entry, tries } : [];
    })
    .sort((a, b) => a.tries - b.tries);
  const errors: unknown[] = [];
  for (const { entry, tries } of unread.slice(0, PER_RUN))
    try {
      states.set(entry.id, (await loadProduct(entry)) ?? tries + 1);
    } catch (error) {
      // Never given up, as the fault may be the whole shop's and pass.
      states.set(entry.id, Math.min(tries + 1, MAX_TRIES - 1));
      errors.push(error);
    }
  const after = JSON.stringify([...states]);
  if (after !== before) await store.put(KEY, after);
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

/** Null when the product has no page, or its address leads to something other than a product. */
async function loadProduct({ id, added }: Entry): Promise<Product | null> {
  const res = await fetchPage(PRODUCT + id);
  if (!res) return null;
  if (!res.url.startsWith(PRODUCT)) {
    await res.body?.cancel();
    return null;
  }
  return { ...parseProduct(id, await textUntil(res, "</h1>")), added };
}

export function parseProduct(id: string, html: string): Product {
  const url = PRODUCT + id;
  const heading = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
  if (!heading) throw new Error(`No product name on ${url}`);
  const meta = (property: string) =>
    decodeHtml(new RegExp(`<meta property="${property}" content="([^"]*)"`).exec(html)?.[1] ?? "");
  const amount = Number(meta("product:price:amount"));
  // The categories come from the breadcrumbs, which are above the product name. Without them there
  // are none, as the other links above it are the site's menu.
  const start = html.indexOf('class="breadcrumbs"');
  if (start < 0) console.error(`No breadcrumbs on ${url}`);
  const crumbs = start < 0 ? "" : html.slice(start, heading.index);
  return {
    title: decodeHtml(heading[1]!.replace(/<[^>]+>/g, "")),
    url,
    description: meta("og:description"),
    price: amount > 0 ? Math.round(amount) : null,
    sections: [...crumbs.matchAll(/href="\/tuoteryhma\/([^"?]+)"/g)].map((match) => match[1]!),
  };
}
