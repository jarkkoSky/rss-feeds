import type { CategoryId } from "./categories.ts";

/** Adding a site: name it here, then write its reader in worker/sources. */
export type SourceId = "muusikoiden" | "kaksikitaraa";
export type Kind = "sell" | "buy" | "other";
export type Condition = "new" | "used" | "unknown";

export const SOURCES: { id: SourceId; name: string; url: string }[] = [
  { id: "muusikoiden", name: "Muusikoiden.net", url: "https://muusikoiden.net/tori/" },
  { id: "kaksikitaraa", name: "Kaksi Kitaraa", url: "https://www.kaksikitaraa.com/" },
];

export interface Listing {
  id: string;
  title: string;
  description: string;
  /** Whole euros; null when the listing gives no price. */
  price: number | null;
  kind: Kind;
  condition: Condition;
  location: string;
  url: string;
  image: string | null;
  category: CategoryId | null;
  /** The site's own category, a path in shared/sections.ts. */
  section: string | null;
}

export interface Item extends Listing {
  source: SourceId;
  first_seen: number;
  /** False when it is sold out or no longer listed. */
  available: boolean;
}

export interface ItemPage {
  items: Item[];
  /** Pass this back to get the next page; null on the last one. */
  next: string | null;
}

export interface WatchInput {
  name: string;
  keywords: string;
  exclude: string;
  min_price: number | null;
  max_price: number | null;
  /** Empty means every site. */
  sources: SourceId[];
  /** Empty means every category, and likewise for the site's own subcategory. */
  category: CategoryId | "";
  section: string;
  condition: "any" | "new" | "used";
  include_wanted: boolean;
  active: boolean;
}

export interface Watch extends WatchInput {
  id: number;
  created_at: number;
}

export interface Hit extends Item {
  watches: string[];
}

export interface SourceStatus {
  source: SourceId;
  last_ok: number | null;
  last_run: number | null;
  last_error: string | null;
  failures: number;
}

export interface Status {
  sources: SourceStatus[];
  devices: number;
  vapidPublicKey: string;
}
