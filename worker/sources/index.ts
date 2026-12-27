import type { Listing, SourceId } from "../../shared/types.ts";
import { kaksiKitaraa } from "./kaksikitaraa.ts";
import { muusikoiden } from "./muusikoiden.ts";

export interface Entry {
  id: string;
  /** Reads the details, which is only done for new entries. Null if it is already gone. */
  load(): Listing | null | Promise<Listing | null>;
}

export interface Reader {
  /** What the site lists now, oldest first. */
  latest(): Promise<Entry[]>;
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
