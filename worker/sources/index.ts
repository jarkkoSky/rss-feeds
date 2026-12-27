import type { Section } from "../../shared/sections.ts";
import type { Listing, SourceId } from "../../shared/types.ts";
import { kaksiKitaraa } from "./kaksikitaraa.ts";
import { muusikoiden } from "./muusikoiden.ts";

export interface Entry {
  id: string;
  /** When it was listed or last changed, if the site says so. */
  changed?: number;
  /** Reads the details, which is only done for new entries. Null if it is already gone. */
  load(): Listing | null | Promise<Listing | null>;
}

export type CatalogEntry = Omit<Listing, "category" | "section"> & {
  /** Only when the page itself tells it. */
  section?: string | null;
  available: boolean;
  changed?: number;
};

export interface CatalogPage {
  entries: CatalogEntry[];
  more: boolean;
  /**
   * For a list in order of `changed`: the times that this page covers. Listings of
   * the section from between them that are not on the page are gone from the site.
   */
  covers?: { from: number; to: number };
}

export interface Catalog {
  /** The site's own categories, in reading order. A listing keeps the first one it is met in. */
  sections: Pick<Section, "path" | "category">[];
  /** How long to wait from the start of one round to the next. */
  every: number;
  /** Go on to further pages in the same run until this many listings are read. One page when left out. */
  enough?: number;
  read(path: string, page: number): Promise<CatalogPage>;
}

export interface Reader {
  /** What the site lists now, oldest first. */
  latest(): Promise<Entry[]>;
  /** True when `latest` lists everything on sale, so that what is missing from it is gone. */
  complete?: boolean;
  /** The way to learn the site's whole range and its categories. */
  catalog: Catalog;
  /** How many new entries to load in one run. A free-plan run gets 10 ms of CPU time and 50 requests. */
  perRun: number;
}

export const READERS: Record<SourceId, Reader> = {
  muusikoiden,
  kaksikitaraa: kaksiKitaraa,
};

/** Must list the same crons as wrangler.jsonc. */
const CRONS: Record<string, SourceId> = {
  "*/10 * * * *": "muusikoiden",
  "5-55/10 * * * *": "kaksikitaraa",
};

export function sourceForCron(cron: string): SourceId {
  const source = CRONS[cron];
  if (!source) throw new Error(`No site is set for the cron ${cron}`);
  return source;
}
