import { SECTIONS } from "../../shared/sections.ts";
import type { Kind, Listing } from "../../shared/types.ts";
import { decodeHtml, fetchPage } from "./fetch.ts";
import type { CatalogPage, Entry, Reader } from "./index.ts";

const SITE = "https://muusikoiden.net";
const FEED = `${SITE}/extra/rss/tori.php`;

/** Tori's list has this many ads on a page, the latest first. */
const PAGE_SIZE = 15;

/** How many pages of the list to go through for the subcategories of new ads. */
const LABEL_PAGES = 4;

const MINUTE = 60_000;

const KINDS: Record<string, Kind> = { Myydään: "sell", Ostetaan: "buy", "Halutaan vuokrata": "buy" };

/**
 * New ads come from the site's own RSS feed, which has the latest 250. It has
 * neither subcategories nor pictures, and the subcategories' own feeds are empty,
 * so those come from Tori's list. A run with no new ads does not open the list's
 * front pages.
 */
export const muusikoiden: Reader = {
  perRun: 250,
  async latest() {
    const list = newestAds();
    return parseFeed(await fetchText(FEED)).map((entry) => ({
      ...entry,
      load: async () => (await list(entry.id)) ?? entry.load(),
    }));
  },
  catalog: {
    sections: SECTIONS.muusikoiden,
    every: 24 * 60 * MINUTE,
    enough: 3 * PAGE_SIZE, // Most subcategories have only a page or two.
    read: async (path, page) => parseList(await fetchText(listUrl(path, page)), page),
  },
};

const listUrl = (category: string, page: number) =>
  `${SITE}/tori/?category=${category}${page > 1 ? `&offset=${(page - 1) * PAGE_SIZE}` : ""}`;

/** Finds an ad among the latest ones, opening each page of the list only when needed. */
function newestAds() {
  const ads = new Map<string, Listing>();
  let page = 0;
  return async (id: string): Promise<Listing | undefined> => {
    while (!ads.has(id) && page < LABEL_PAGES) {
      page++;
      const { entries } = parseList(await fetchText(listUrl("0", page)), page);
      for (const { section = null, ...ad } of entries) {
        const category = SECTIONS.muusikoiden.find(({ path }) => path === section)?.category ?? null;
        ads.set(ad.id, { ...ad, section, category });
      }
    }
    return ads.get(id);
  };
}

async function fetchText(url: string): Promise<string> {
  const res = await fetchPage(url);
  if (!res) throw new Error(`${url} was not found`);
  return new TextDecoder("iso-8859-15").decode(await res.arrayBuffer());
}

type FeedEntry = Omit<Entry, "load"> & { load(): Listing };

export function parseFeed(xml: string): FeedEntry[] {
  if (!xml.includes("<rss")) throw new Error("The site did not send its feed.");
  const entries: FeedEntry[] = [];
  for (const item of xml.split("<item>").slice(1)) {
    const id = /<link>https:\/\/muusikoiden\.net\/tori\/ilmoitus\/(\d+)<\/link>/.exec(item)?.[1];
    if (!id) continue;
    const time = Date.parse(/<pubDate>([^<]+)</.exec(item)?.[1] ?? "");
    // To the minute, as in the list, so that the two agree on the order.
    entries.push({ id, changed: time ? time - (time % MINUTE) : undefined, load: () => parseFeedAd(id, item) });
  }
  return entries.reverse(); // The feed has the newest first.
}

function parseFeedAd(id: string, item: string): Listing {
  // "27.12.2026, Myydään: Pearl P-900 (Leppävirta)"
  const heading = decodeHtml(/<title>([\s\S]*?)<\/title>/.exec(item)?.[1] ?? "");
  const parts = /^[\d.]+, ([^:]+): (.*?)(?: \(([^()]*)\))?$/.exec(heading);
  if (!parts) throw new Error(`Ad ${id} has an unexpected title: ${heading}`);
  // The description is HTML escaped inside XML, so it is decoded twice.
  const html = decodeHtml(/<description>([\s\S]*?)<\/description>/.exec(item)?.[1] ?? "");
  const [body = "", price = ""] = html.split("<b>Hinta:</b>");
  return { ...common(id, parts[1]!, body, price), title: parts[2]!, location: parts[3] ?? "", image: null, category: null, section: null };
}

/** Reads one page of Tori's list. Page 1 is the latest ads. */
export function parseList(html: string, page: number): CatalogPage {
  if (!html.includes("Tori &middot; Muusikoiden.net</title>")) throw new Error("The site did not send Tori's list.");
  // "<b>Ilmoitukset 16&ndash;30</b> (742)"
  const count = /Ilmoitukset[^(]*\((\d+)\)/.exec(html);
  const entries: CatalogPage["entries"] = [];
  for (const ad of html.split('<table class="tori-advert">').slice(1)) {
    const [, kind, id, title] = /<b>([^<:]+):<\/b> <a href="\/tori\/ilmoitus\/(\d+)">([\s\S]*?)<\/a>/.exec(ad) ?? [];
    const changed = finnishTime(/<b>Lisätty:<\/b> ([\d. :]+)/.exec(ad)?.[1] ?? "");
    if (!id || !changed) throw new Error("Tori's list has changed, and its ads cannot be read.");
    const [, body = "", rest = ""] = /<font class="msg">([\s\S]*?)<\/font>((?:<br>)*(?:<b>Hinta:|<\/td>)[\s\S]*)/.exec(ad) ?? [];
    const price = /<b>Hinta:<\/b>([^<]*)/.exec(rest)?.[1] ?? "";
    const image = /\/dyn\/tori\/\d+-q\.jpg/.exec(ad)?.[0];
    entries.push({
      ...common(id, kind!, body, price),
      title: decodeHtml(title!),
      // "Porvoo (Etelä-Suomen lääni)"
      location: decodeHtml(/<b>Paikkakunta:<\/b>([^<(]*)/.exec(rest)?.[1] ?? ""),
      image: image ? SITE + image : null,
      // The main category comes first, and then the subcategory.
      section: /<b>Osasto:<\/b>.*?&rsaquo; <a href="\.\/\?category=(\d+)">/.exec(rest)?.[1] ?? null,
      changed,
      available: true,
    });
  }
  // Without the count, one full page cannot be told from the first of many.
  const total = count ? Number(count[1]) : entries.length;
  if (entries.length === 0 ? total > (page - 1) * PAGE_SIZE : !count && entries.length === PAGE_SIZE)
    throw new Error("Tori's list has changed, and its ads cannot be read.");
  const more = total > page * PAGE_SIZE;
  const times = entries.map((entry) => entry.changed!);
  return {
    entries,
    more,
    covers: { from: more ? Math.min(...times) : 0, to: page === 1 ? Infinity : Math.max(0, ...times) },
  };
}

function common(id: string, kind: string, body: string, price: string) {
  const euros = /\d[\d ]*/.exec(decodeHtml(price))?.[0].replace(/ /g, "");
  return {
    id,
    description: decodeHtml(body.replace(/<[^>]+>/g, " ")).slice(0, 2000),
    price: euros ? Number(euros) : null,
    kind: KINDS[kind] ?? "other",
    condition: "used" as const, // Tori is for private sellers' own things.
    url: `${SITE}/tori/ilmoitus/${id}`,
  };
}

/** "27.12.2026 12:43" on a Finnish clock. */
export function finnishTime(text: string): number | undefined {
  const [, day, month, year, hour, minute] = /^(\d+)\.(\d+)\.(\d+) (\d+):(\d+)/.exec(text) ?? [];
  if (!year) return undefined;
  const winter = Date.UTC(+year, +month! - 1, +day!, +hour! - 2, +minute!);
  // Summer time runs between the last Sundays of March and October, from 01:00 UTC.
  const change = (of: number) => {
    const last = new Date(Date.UTC(+year, of, 31, 1));
    return last.getTime() - last.getUTCDay() * 24 * 60 * MINUTE;
  };
  return winter >= change(2) && winter < change(9) ? winter - 60 * MINUTE : winter;
}
