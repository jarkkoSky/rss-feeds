const USER_AGENT = "Hakuvahti/1.0 (personal new-listing alerts)";

/** Returns the page, or null when it no longer exists. */
export async function fetchPage(url: string): Promise<Response | null> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "fi" },
    signal: AbortSignal.timeout(20_000),
  });
  if (res.ok) return res;
  await res.body?.cancel();
  if (res.status === 404 || res.status === 410) return null;
  throw new Error(`${new URL(url).host} answered ${res.status}`);
}

/** Reads the page only as far as `end`, to save bandwidth and CPU time. */
export async function textUntil(res: Response, end: string): Promise<string> {
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  let tail = ""; // Only the newest piece is searched: rescanning `text` would cost more each time.
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += value;
    tail += value;
    if (tail.includes(end)) {
      await reader.cancel();
      return text;
    }
    tail = tail.slice(-end.length);
  }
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
