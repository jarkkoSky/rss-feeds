import type { Item, WatchInput } from "./types.ts";

/** Lowercase and strip accents, so "sahkokitara" finds "Sähkökitara". */
export function normalize(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Short words such as "SG" or "LP" must stand alone; longer ones may sit inside
 * a word, because Finnish compounds would otherwise be missed ("kitara" in
 * "sähkökitara", "tele" in "telecaster").
 */
function hasWord(text: string, word: string): boolean {
  if (word.length > 3) return text.includes(word);
  for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) {
    const before = text[at - 1] ?? " ";
    const after = text[at + word.length] ?? " ";
    if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) return true;
  }
  return false;
}

/** "les paul, sg" → [["les","paul"],["sg"]]: any phrase, all of its words. */
function phrases(input: string): string[][] {
  return normalize(input)
    .split(/[,\n]/)
    .map((phrase) => phrase.split(/\s+/).filter(Boolean))
    .filter((words) => words.length > 0);
}

export function compileWatch(watch: WatchInput): (item: Item, text?: string) => boolean {
  const wanted = phrases(watch.keywords);
  const excluded = phrases(watch.exclude);
  return (item, text = searchText(item)) => {
    if (watch.sources.length > 0 && !watch.sources.includes(item.source)) return false;
    if (watch.category && item.category !== watch.category) return false;
    if (watch.section && item.section !== watch.section) return false;
    if (item.kind === "buy" && !watch.include_wanted) return false;
    // Listings that do not state a condition or price stay in: a missed item is
    // worse than one extra notification.
    if (watch.condition !== "any" && item.condition !== "unknown" && item.condition !== watch.condition)
      return false;
    if (item.price !== null) {
      if (watch.min_price !== null && item.price < watch.min_price) return false;
      if (watch.max_price !== null && item.price > watch.max_price) return false;
    }
    const all = (words: string[]) => words.every((word) => hasWord(text, word));
    if (wanted.length > 0 && !wanted.some(all)) return false;
    return !excluded.some(all);
  };
}

export function searchText(item: Item): string {
  return normalize(`${item.title} ${item.description}`);
}
