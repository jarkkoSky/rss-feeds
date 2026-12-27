import type { Kind, Listing } from "../../shared/types.ts";
import { decodeHtml, fetchPage } from "./fetch.ts";
import type { Entry, Reader } from "./index.ts";

const FEED = "https://muusikoiden.net/extra/rss/tori.php";

const KINDS: Record<string, Kind> = { Myydään: "sell", Ostetaan: "buy", "Halutaan vuokrata": "buy" };

/** Reads the site's own RSS feed, which holds the full text of the last 200 or so ads. */
export const muusikoiden: Reader = {
  perRun: 40,
  async latest() {
    const res = await fetchPage(FEED);
    if (!res) throw new Error(`${FEED} was not found`);
    return parseFeed(new TextDecoder("iso-8859-15").decode(await res.arrayBuffer()));
  },
};

export function parseFeed(xml: string): Entry[] {
  const entries: Entry[] = [];
  for (const item of xml.split("<item>").slice(1)) {
    const id = /<link>https:\/\/muusikoiden\.net\/tori\/ilmoitus\/(\d+)<\/link>/.exec(item)?.[1];
    if (id) entries.push({ id, load: () => parseAd(id, item) });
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
  };
}
