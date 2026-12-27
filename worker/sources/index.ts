import type { Listing, SourceId } from "../../shared/types.ts";
import { kaksiKitaraa } from "./kaksikitaraa.ts";

export interface Reader {
  /** Ids of the newest listings, oldest first. */
  latestIds(): Promise<string[]>;
  /** One listing's details, or null if it is already gone. */
  listing(id: string): Promise<Listing | null>;
}

export const READERS: Record<SourceId, Reader> = {
  kaksikitaraa: kaksiKitaraa,
};

/** Must list the same crons as wrangler.jsonc. */
const CRONS: Record<string, SourceId> = {
  "*/10 * * * *": "kaksikitaraa",
};

export function sourceForCron(cron: string): SourceId {
  const source = CRONS[cron];
  if (!source) throw new Error(`No site is set for the cron ${cron}`);
  return source;
}
