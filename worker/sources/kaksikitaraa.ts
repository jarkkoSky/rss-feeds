import type { CategoryId } from "../../shared/categories.ts";
import type { Condition, Listing } from "../../shared/types.ts";
import { decodeHtml, fetchPage, textUntil } from "./fetch.ts";
import type { CatalogEntry, CatalogPage, Entry, Reader } from "./index.ts";

const SHOP = "https://www.kaksikitaraa.com";

const SECTIONS: { path: string; category: CategoryId }[] = [
  { path: "sahkokitarat", category: "electric" },
  { path: "akustiset-kitarat", category: "acoustic" },
  { path: "bassot", category: "bass" },
  { path: "ukulelet", category: "instruments" },
  { path: "kosketinsoittimet", category: "keys" },
  { path: "vahvistimet-", category: "amps" },
  { path: "kaapit", category: "amps" },
  { path: "elementit", category: "amps" },
  { path: "aktiivikaapit", category: "studio" },
  { path: "efektit-ja-pedaalit", category: "effects" },
  { path: "kitaramikrofonit", category: "parts" },
  { path: "soitinten-osat", category: "parts" },
  { path: "mikrofonit", category: "studio" },
  { path: "mikserit-ja-tallentimet", category: "studio" },
  { path: "kuulokkeet", category: "studio" },
  { path: "kielet", category: "accessories" },
  { path: "johdot", category: "accessories" },
  { path: "soitinlaukut", category: "accessories" },
  { path: "hihnat-ja-hihnalukot", category: "accessories" },
  { path: "telineet-ja-jalustat", category: "accessories" },
  { path: "plektrat", category: "accessories" },
  { path: "tarvikkeet", category: "accessories" },
  { path: "nostalgic-art", category: "other" },
];

/**
 * New products come from the shop's sitemap, which is small and covers every
 * category in order of creation. The category pages are some 800 kB each.
 */
export const kaksiKitaraa: Reader = {
  complete: true,
  perRun: 3, // Each one is a page of some 300 kB.
  async latest() {
    const index = await fetchText(`${SHOP}/sitemap.xml`);
    const files = locations(index).filter((url) => url.startsWith(`${SHOP}/fi-sitemap-products.xml`));
    const entries: Entry[] = [];
    for (const file of files)
      for (const [, url, changed] of (await fetchText(file)).matchAll(/<loc>([^<]+)<\/loc>(?:<lastmod>([^<]+))?/g))
        if (url!.startsWith(`${SHOP}/tuote/`)) {
          const id = url!.slice(`${SHOP}/tuote/`.length);
          entries.push({ id, changed: Date.parse(changed ?? "") || undefined, load: () => loadProduct(id) });
        }
    return entries;
  },
  catalog: {
    sections: SECTIONS,
    every: 24 * 3600_000,
    async read(path, page) {
      const res = await fetchPage(`${SHOP}/tuoteryhma/${path}?page=${page}`);
      return res ? parseSection(await res.text()) : { entries: [], more: false };
    },
  },
};

async function loadProduct(id: string): Promise<Listing | null> {
  const res = await fetchPage(`${SHOP}/tuote/${id}`);
  return res && parseProduct(id, await textUntil(res, "</h1>"));
}

export function parseProduct(id: string, html: string): Listing {
  const heading = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1];
  if (!heading) throw new Error(`No product name on ${SHOP}/tuote/${id}`);
  const title = decodeHtml(heading.replace(/<[^>]+>/g, ""));
  const amount = Number(meta(html, "product:price:amount"));
  return {
    id,
    title,
    description: meta(html, "og:description"),
    price: amount > 0 ? Math.round(amount) : null,
    kind: "sell",
    condition: condition(`${title} ${id}`),
    location: "Tampere",
    url: `${SHOP}/tuote/${id}`,
    category: section(html),
    image: meta(html, "og:image").replace(/\?.*$/, "?w=280&h=280") || null,
  };
}

export function parseSection(html: string): CatalogPage {
  const entries: CatalogEntry[] = [];
  for (const card of html.split('<div class="product-card-grid-item').slice(1)) {
    const id = /href="\/tuote\/([^"?]+)/.exec(card)?.[1];
    const name = /product-name-text[^>]*>([^<]+)</.exec(card)?.[1];
    if (!id || !name) continue;
    const title = decodeHtml(name);
    const euros = /class="text-price[^>]*>\s*([\d\s]+)/.exec(card)?.[1]?.replace(/\D/g, "");
    entries.push({
      id,
      title,
      description: "",
      kind: "sell",
      price: euros ? Number(euros) : null,
      condition: condition(`${title} ${id}`),
      location: "Tampere",
      url: `${SHOP}/tuote/${id}`,
      image: /data-src="([^"]+)"/.exec(card)?.[1] ?? null,
      available: !/product-badge-content">\s*Loppunut/.test(card),
    });
  }
  const [, page, pages] = /Sivu (\d+) \/ (\d+)/.exec(html) ?? [];
  return { entries, more: Number(page) < Number(pages) };
}

/** The category comes from the breadcrumbs above the product name. */
function section(html: string): CategoryId | null {
  const crumbs = html.slice(html.indexOf('class="breadcrumbs"'));
  const paths = [...crumbs.matchAll(/href="\/tuoteryhma\/([^"?]+)"/g)].map((match) => match[1]);
  return SECTIONS.find(({ path }) => paths.includes(path))?.category ?? null;
}

/** The shop marks every product as new for search engines, so go by its name. */
function condition(name: string): Condition {
  if (/k[äa]ytetty/i.test(name)) return "used";
  return /(^|[^a-zäö])uusi([^a-zäö]|$)/i.test(name) ? "new" : "unknown";
}

const meta = (html: string, property: string) =>
  decodeHtml(new RegExp(`<meta property="${property}" content="([^"]*)"`).exec(html)?.[1] ?? "");

const locations = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => decodeHtml(match[1]!));

async function fetchText(url: string): Promise<string> {
  const res = await fetchPage(url);
  if (!res) throw new Error(`${url} was not found`);
  return res.text();
}
