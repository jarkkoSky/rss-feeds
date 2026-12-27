import type { Condition, Listing } from "../../shared/types.ts";
import { decodeHtml, fetchPage, textUntil } from "./fetch.ts";
import type { Entry, Reader } from "./index.ts";

const SHOP = "https://www.kaksikitaraa.com";

/**
 * New products come from the shop's sitemap, which is small and covers every
 * category in order of creation. The category pages are some 800 kB each.
 */
export const kaksiKitaraa: Reader = {
  perRun: 3, // Each one is a page of some 300 kB.
  async latest() {
    const index = await fetchText(`${SHOP}/sitemap.xml`);
    const files = locations(index).filter((url) => url.startsWith(`${SHOP}/fi-sitemap-products.xml`));
    const entries: Entry[] = [];
    for (const file of files)
      for (const url of locations(await fetchText(file)))
        if (url.startsWith(`${SHOP}/tuote/`)) {
          const id = url.slice(`${SHOP}/tuote/`.length);
          entries.push({ id, load: () => loadProduct(id) });
        }
    return entries;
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
    image: meta(html, "og:image").replace(/\?.*$/, "?w=280&h=280") || null,
  };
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
