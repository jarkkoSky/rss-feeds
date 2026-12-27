import { describe, expect, it } from "vitest";
import { compileWatch } from "../shared/match.ts";
import type { Item, WatchInput } from "../shared/types.ts";

const item = (change: Partial<Item> = {}): Item => ({
  source: "kaksikitaraa", id: "1", title: "Fender Telecaster 1998", description: "Hyvä sähkökitara, laukku mukana",
  price: 700, kind: "sell", condition: "used", location: "Tampere", url: "", image: null, first_seen: 0, category: null, section: null, available: true, ...change,
});
const watch = (change: Partial<WatchInput> = {}): WatchInput => ({
  name: "", keywords: "", exclude: "", min_price: null, max_price: null, sources: [], category: "", section: "", condition: "any",
  include_wanted: false, active: true, ...change,
});
const matches = (w: Partial<WatchInput>, i: Partial<Item> = {}) => compileWatch(watch(w))(item(i));

describe("compileWatch", () => {
  it("needs every word of any one phrase", () => {
    expect(matches({ keywords: "fender tele" })).toBe(true);
    expect(matches({ keywords: "gibson tele" })).toBe(false);
    expect(matches({ keywords: "gibson tele, 1998" })).toBe(true);
  });
  it("finds compounds and ignores accents and case", () => {
    expect(matches({ keywords: "KITARA" })).toBe(true);
    expect(matches({ keywords: "sahkokitara" })).toBe(true);
  });
  it("takes short words only on their own", () => {
    expect(matches({ keywords: "SG" }, { title: "Gibson SG-61" })).toBe(true);
    expect(matches({ keywords: "SG" }, { title: "msgpack" })).toBe(false);
  });
  it("leaves out excluded words", () => {
    expect(matches({ keywords: "tele", exclude: "squier, laukku" })).toBe(false);
  });
  it("applies price limits but keeps listings without a price", () => {
    expect(matches({ max_price: 700 })).toBe(true);
    expect(matches({ max_price: 699 })).toBe(false);
    expect(matches({ min_price: 701 })).toBe(false);
    expect(matches({ max_price: 1 }, { price: null })).toBe(true);
  });
  it("filters on site, condition and wanted ads", () => {
    expect(matches({ keywords: "tele", sources: ["muusikoiden"] })).toBe(false);
    expect(matches({ keywords: "tele", condition: "new" })).toBe(false);
    expect(matches({ keywords: "tele", condition: "new" }, { condition: "unknown" })).toBe(true);
    expect(matches({ keywords: "tele" }, { kind: "buy" })).toBe(false);
    expect(matches({ keywords: "tele", include_wanted: true }, { kind: "buy" })).toBe(true);
  });
});
