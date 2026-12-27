import type { CategoryId } from "../../shared/categories.ts";
import type { Kind, Listing } from "../../shared/types.ts";
import { decodeHtml, fetchPage } from "./fetch.ts";
import type { Entry, Reader } from "./index.ts";

const FEED = "https://muusikoiden.net/extra/rss/tori.php";

const KINDS: Record<string, Kind> = { Myydään: "sell", Ostetaan: "buy", "Halutaan vuokrata": "buy" };

/** Tori's main categories. The feed takes their numbers. */
const SECTIONS: { path: string; category: CategoryId }[] = [
  { path: "8", category: "electric" },
  { path: "1", category: "acoustic" },
  { path: "13", category: "bass" },
  { path: "40", category: "amps" },
  { path: "45", category: "amps" },
  { path: "55", category: "effects" },
  { path: "87", category: "parts" },
  { path: "18", category: "drums" },
  { path: "28", category: "keys" },
  { path: "33", category: "instruments" },
  { path: "50", category: "studio" },
  { path: "60", category: "studio" }, // PA
  { path: "66", category: "studio" }, // Studio and computers
  { path: "76", category: "studio" }, // DJ gear
  { path: "81", category: "accessories" }, // Cases and stands
  { path: "93", category: "other" }, // Lights
  { path: "98", category: "other" }, // Hi-fi
  { path: "103", category: "other" }, // Records
  { path: "108", category: "other" }, // Books
  { path: "112", category: "other" }, // Recording and live services
  { path: "116", category: "other" }, // Rehearsal rooms
  { path: "120", category: "other" },
];

/** A feed holds at most this many ads, the latest ones. */
const FEED_SIZE = 250;

/**
 * Reads the site's own RSS feeds, which hold the full text of the ads. The main
 * feed has every new ad but no categories; each category has a feed of its own.
 */
export const muusikoiden: Reader = {
  perRun: FEED_SIZE,
  latest: () => readFeed(FEED),
  catalog: {
    sections: SECTIONS,
    every: 0,
    async read(path, _page, missing) {
      const feed = await readFeed(`${FEED}?category=${path}`);
      if (feed.length === 0) return { entries: [], more: false };
      const ids = feed.map((entry) => entry.id);
      const wanted = await missing(ids);
      return {
        entries: feed.filter((entry) => wanted.has(entry.id)).map((entry) => ({ ...entry.load(), changed: entry.changed, available: true })),
        more: false,
        all: { ids, since: feed.length < FEED_SIZE ? 0 : (feed[0]!.changed ?? Infinity) },
      };
    },
  },
};

async function readFeed(url: string) {
  const res = await fetchPage(url);
  if (!res) throw new Error(`${url} was not found`);
  const xml = new TextDecoder("iso-8859-15").decode(await res.arrayBuffer());
  if (!xml.includes("<rss")) throw new Error("The site did not send its feed.");
  return parseFeed(xml);
}

type FeedEntry = Omit<Entry, "load"> & { load(): Listing };

export function parseFeed(xml: string): FeedEntry[] {
  const entries: FeedEntry[] = [];
  for (const item of xml.split("<item>").slice(1)) {
    const id = /<link>https:\/\/muusikoiden\.net\/tori\/ilmoitus\/(\d+)<\/link>/.exec(item)?.[1];
    if (!id) continue;
    const changed = Date.parse(/<pubDate>([^<]+)</.exec(item)?.[1] ?? "") || undefined;
    entries.push({ id, changed, load: () => parseAd(id, item) });
  }
  return entries.reverse(); // The feed has the newest first.
}

function parseAd(id: string, item: string): Listing {
  // "27.12.2026, Myydään: Pearl P-900 (Leppävirta)"
  const heading = decodeHtml(/<title>([\s\S]*?)<\/title>/.exec(item)?.[1] ?? "");
  const parts = /^[\d.]+, ([^:]+): (.*?)(?: \(([^()]*)\))?$/.exec(heading);
  if (!parts) throw new Error(`Ad ${id} has an unexpected title: ${heading}`);
  // The description is HTML escaped inside XML, so it is decoded twice.
  const html = decodeHtml(/<description>([\s\S]*?)<\/description>/.exec(item)?.[1] ?? "");
  const [body = "", price = ""] = html.split("<b>Hinta:</b>");
  const euros = /\d[\d ]*/.exec(decodeHtml(price))?.[0].replace(/ /g, "");
  return {
    id,
    title: parts[2]!,
    description: decodeHtml(body.replace(/<[^>]+>/g, " ")).slice(0, 2000),
    price: euros ? Number(euros) : null,
    kind: KINDS[parts[1]!] ?? "other",
    condition: "used", // Tori is for private sellers' own things.
    location: parts[3] ?? "",
    url: `https://muusikoiden.net/tori/ilmoitus/${id}`,
    image: null,
    category: null,
  };
}
