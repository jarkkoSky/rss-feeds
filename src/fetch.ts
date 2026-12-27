/** Returns the page's text, or null when it no longer exists. */
export async function fetchText(url: string): Promise<string | null> {
  const res = await fetch(url, {
    headers: { "User-Agent": "rss-feeds/1.0 (personal feeds)", "Accept-Language": "fi" },
    signal: AbortSignal.timeout(20_000),
  });
  if (res.ok) return res.text();
  if (res.status === 404 || res.status === 410) return null;
  throw new Error(`${url} answered ${res.status}`);
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", euro: "€",
  auml: "ä", ouml: "ö", aring: "å", Auml: "Ä", Ouml: "Ö", Aring: "Å", eacute: "é", rsquo: "’", hellip: "…",
  oslash: "ø", Oslash: "Ø", uuml: "ü", Uuml: "Ü", sup2: "²", frac12: "½", deg: "°", times: "×",
};

export const decodeHtml = (html: string) =>
  html
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) =>
      dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (ENTITIES[name] ?? all))
    .replace(/\s+/g, " ")
    .trim();
