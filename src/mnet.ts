import { decodeHtml, fetchPage } from "./fetch.ts";
import type { Chosen } from "./filters.ts";
import type { Item } from "./rss.ts";

const SITE = "https://muusikoiden.net";

/** Tori's list has this many ads on a page, the latest first. */
const PAGE_SIZE = 15;
const PAGES = 3;

/** For how long Cloudflare may answer with a page it has already read, in seconds. */
export const FRESH = 15 * 60;

/** The site's own RSS has no ads for subcategories, so the ads come from Tori's list. */
export async function listAds(chosen: Chosen): Promise<Item[]> {
  const ads = new Map<string, Item>(); // By address: an ad moves to the next page when a new one comes in.
  for (let page = 1; page <= PAGES; page++) {
    const { items, more } = parseList(await fetchList(listUrl(chosen, page)), page);
    for (const item of items) if (!ads.has(item.url)) ads.set(item.url, item);
    if (!more) break;
  }
  return [...ads.values()];
}

export function listUrl(chosen: Chosen, page = 1): string {
  const query = Object.entries({ category: "0", ...chosen }).map(([name, value]) => `${name}=${encodeLatin(value)}`);
  if (page > 1) query.push(`offset=${(page - 1) * PAGE_SIZE}`);
  return `${SITE}/tori/?${query.join("&")}`;
}

/** The site is in ISO-8859-15, its addresses too. */
const encodeLatin = (text: string) =>
  text.replace(/[^\w.-]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);

async function fetchList(url: string): Promise<string> {
  const res = await fetchPage(url, { cacheEverything: true, cacheTtlByStatus: { "200-299": FRESH } });
  if (!res) throw new Error(`${url} was not found`);
  return new TextDecoder("iso-8859-15").decode(await res.arrayBuffer());
}

/** Reads one page of Tori's list. Sellers' names and contact details are left out. */
export function parseList(html: string, page: number): { items: Item[]; more: boolean } {
  // Some visitors get a browser check instead of the list.
  if (!html.includes("Tori &middot; Muusikoiden.net</title>")) throw new Error("The site did not send Tori's list.");
  const items = html.split('<table class="tori-advert">').slice(1).map(parseAd);
  // "<b>Ilmoitukset 16&ndash;30</b> (742)"
  const count = /Ilmoitukset[^(]*\((\d+)\)/.exec(html);
  // Without the count, one full page cannot be told from the first of many.
  const total = count ? Number(count[1]) : items.length;
  if (items.length === 0 ? total > (page - 1) * PAGE_SIZE : !count && items.length === PAGE_SIZE)
    throw new Error("Tori's list has changed, and its ads cannot be read.");
  return { items, more: total > page * PAGE_SIZE };
}

function parseAd(ad: string): Item {
  const [, type, id, title] = /<b>([^<:]+):<\/b> <a href="\/tori\/ilmoitus\/(\d+)">([\s\S]*?)<\/a>/.exec(ad) ?? [];
  const added = finnishTime(/<b>Lisätty:<\/b> ([\d. :]+)/.exec(ad)?.[1] ?? "");
  if (!id || !added) throw new Error("Tori's list has changed, and its ads cannot be read.");
  const [, body = "", rest = ""] =
    /<font class="msg">([\s\S]*?)<\/font>((?:<br>)*(?:<b>Hinta:|<\/td>)[\s\S]*)/.exec(ad) ?? [];
  // "1 650 &euro;"
  const euros = /\d[\d ]*/.exec(decodeHtml(/<b>Hinta:<\/b>([^<]*)/.exec(rest)?.[1] ?? ""))?.[0].replace(/ /g, "");
  // "Porvoo (Etelä-Suomen lääni)"
  const place = decodeHtml(/<b>Paikkakunta:<\/b>([^<(]*)/.exec(rest)?.[1] ?? "");
  const image = /\/dyn\/tori\/\d+-q\.jpg/.exec(ad)?.[0];
  return {
    title: `${decodeHtml(type!)}: ${decodeHtml(title!)}${place && ` (${place})`}`,
    url: `${SITE}/tori/ilmoitus/${id}`,
    description: body.split(/<br ?\/?>/).map((line) => decodeHtml(line.replace(/<[^>]+>/g, ""))).join("\n").trim(),
    price: euros ? Number(euros) : null,
    image: image ? SITE + image : null,
    added,
  };
}

/** "27.12.2026 12:43" on a Finnish clock. */
export function finnishTime(text: string): number | undefined {
  const [, day, month, year, hour, minute] = /^(\d+)\.(\d+)\.(\d+) (\d+):(\d+)/.exec(text) ?? [];
  if (!year) return undefined;
  const HOUR = 3600_000;
  const winter = Date.UTC(+year, +month! - 1, +day!, +hour! - 2, +minute!);
  // Summer time runs between the last Sundays of March and October, from 01:00 UTC.
  const change = (of: number) => {
    const last = new Date(Date.UTC(+year, of, 31, 1));
    return last.getTime() - last.getUTCDay() * 24 * HOUR;
  };
  return winter >= change(2) && winter < change(9) ? winter - HOUR : winter;
}
