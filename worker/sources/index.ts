import type { Section } from "../../shared/sections.ts";
import type { Listing, SourceId } from "../../shared/types.ts";
import { kaksiKitaraa } from "./kaksikitaraa.ts";
import { muusikoiden } from "./muusikoiden.ts";

export interface Entry {
  id: string;
  /** Reads the details, which is only done for new entries. Null if it is already gone. */
  /** When it was listed or last changed, if the site says so. */
  changed?: number;
  load(): Listing | null | Promise<Listing | null>;
}

export type CatalogEntry = Omit<Listing, "category"> & {
  available: boolean;
  changed?: number;
};

export interface CatalogPage {
  entries: CatalogEntry[];
  more: boolean;
  /**
   * For a list of everything from `since` on: all of its ids. Newer listings
   * of the section that are not among them have been removed from the site.
   */
  all?: { ids: string[]; since: number };
}

export interface Catalog {
  /** The site's own categories, in reading order. A listing keeps the first one it is met in. */
  sections: Pick<Section, "path" | "category">[];
  /** How long to wait from the start of one round to the next. */
  every: number;
  /** Go on to further pages in the same run until this many listings are read. One page when left out. */
  enough?: number;
  /** `missing` tells which ids are not stored yet, for a site where reading each entry costs time. */
  read(path: string, page: number, missing: (ids: string[]) => Promise<Set<string>>): Promise<CatalogPage>;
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
