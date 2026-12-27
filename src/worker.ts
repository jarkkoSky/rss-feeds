import type { ExportedHandler, KVNamespace } from "@cloudflare/workers-types";
import { BadFilter, type Chosen, FEEDS, readFilters, type SiteId, titleFor } from "./filters.ts";
import { checkShop, knownProducts, SHOP } from "./kaksikitaraa.ts";
import { FRESH, listAds, listUrl } from "./mnet.ts";
import { buildPage } from "./page.ts";
import { buildFeed, type Item } from "./rss.ts";

export interface Env {
  STORE: KVNamespace;
}

const FEED_SIZE = 30;

const SITES: Record<SiteId, { link(chosen: Chosen): string; items(chosen: Chosen, env: Env): Promise<Item[]> }> = {
  mnet: { link: (chosen) => listUrl(chosen), items: listAds },
  kaksikitaraa: {
    link: ({ category }) => (category ? `${SHOP}/tuoteryhma/${category}` : `${SHOP}/`),
    async items({ category }, env) {
      const products = await knownProducts(env.STORE);
      if (!products) throw new Error("The shop has not been read yet.");
      return products.filter(({ sections }) => !category || sections.includes(category)).slice(0, FEED_SIZE);
    },
  },
};

const text = (body: string, status: number, headers = {}) =>
  new Response(`${body}\n`, { status, headers: { "Content-Type": "text/plain; charset=utf-8", ...headers } });

export async function answer(request: { method: string; url: string }, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return text("Only GET works here.", 405, { Allow: "GET, HEAD" });
  const { pathname, search } = new URL(request.url);
  if (pathname === "/") return new Response(buildPage(), { headers: { "Content-Type": "text/html; charset=utf-8" } });
  const site = /^\/sites\/([^/]+)\/rss\/?$/.exec(pathname)?.[1] ?? "";
  if (!Object.hasOwn(SITES, site)) return text("There is no such feed. The front page lists them.", 404);

  const feed = FEEDS[site as SiteId];
  const { link, items } = SITES[site as SiteId];
  try {
    const chosen = readFilters(feed, search);
    const xml = buildFeed({ title: titleFor(feed, chosen), link: link(chosen), language: "fi" }, await items(chosen, env));
    return new Response(xml, {
      headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": `public, max-age=${FRESH}` },
    });
  } catch (error) {
    if (error instanceof BadFilter) return text(error.message, 400);
    // Never an empty feed: a reader would take that as nothing being there.
    console.error(error);
    return text("The site could not be read just now. Try again later.", 503, { "Retry-After": String(FRESH) });
  }
}

export default {
  // The two Response types, Node's and Cloudflare's, differ only on paper.
  fetch: (request, env) => answer(request, env) as never,
  scheduled: (_controller, env) => checkShop(env.STORE),
} satisfies ExportedHandler<Env>;
