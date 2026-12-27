import type { RequestInitCfProperties } from "@cloudflare/workers-types";

/** Returns the page, or null when it no longer exists. */
export async function fetchPage(url: string, cf?: RequestInitCfProperties): Promise<Response | null> {
  const init: RequestInit & { cf?: RequestInitCfProperties } = {
    headers: { "User-Agent": "rss-feeds/1.0 (personal feeds)", "Accept-Language": "fi" },
    signal: AbortSignal.timeout(20_000),
    cf,
  };
  const res = await fetch(url, init);
  if (res.ok) return res;
  await res.body?.cancel();
  if (res.status === 404 || res.status === 410) return null;
  throw new Error(`${url} answered ${res.status}`);
}

/** Reads the page only as far as `end`, to save CPU time, of which a free Worker has little. */
export async function textUntil(res: Response, end: string): Promise<string> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    // Only the newest piece is searched, with enough before it for an `end` cut in two.
    const from = Math.max(0, text.length - end.length);
    text += decoder.decode(value, { stream: true });
    if (text.includes(end, from)) {
      await reader.cancel();
      return text;
    }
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
