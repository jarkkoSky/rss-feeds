import type { CategoryId } from "./categories.ts";
import type { SourceId } from "./types.ts";

/** A category as the site itself has it. */
export interface Section {
  /** The site's own id for it, as used in its addresses. */
  path: string;
  name: string;
  /** The site's main category that this belongs to. */
  group: string;
  category: CategoryId;
}

// Tori's main categories with their subcategories, in the site's own words.
const TORI: { category: CategoryId; name: string; parts: Record<string, string> }[] = [
  { category: "electric", name: "Sähkökitarat", parts: { 9: "Vasurit", 10: "7+-kieliset", 11: "Baritonit", 12: "Muut" } },
  { category: "acoustic", name: "Akustiset kitarat", parts: { 2: "Vasurit", 3: "12-kieliset", 4: "Teräskieliset", 5: "Nailonkieliset", 6: "Elektroakustiset", 7: "Muut" } },
  { category: "bass", name: "Bassot", parts: { 14: "Vasurit", 15: "Akustiset", 16: "5+-kieliset", 17: "Muut" } },
  { category: "amps", name: "Kitaravahvistimet ja -kaapit", parts: { 41: "Kombot", 42: "Nupit", 43: "Kaapit", 44: "Muut" } },
  { category: "amps", name: "Bassovahvistimet ja -kaapit", parts: { 46: "Kombot", 47: "Nupit", 48: "Kaapit", 49: "Muut" } },
  { category: "effects", name: "Efektit, pedaalit", parts: { 56: "Kitara", 57: "Basso", 58: "Tarvikkeet", 59: "Muut" } },
  { category: "parts", name: "Kitara- ja bassovaraosat", parts: { 52: "Kitaramikrofonit", 53: "Bassomikrofonit", 124: "Rungot ja kaulat", 90: "Tallat", 125: "Virittimet", 126: "Plektrasuojat", 91: "Kaapelit", 92: "Muut" } },
  { category: "drums", name: "Rummut", parts: { 20: "Setit", 19: "Sähkörummut", 21: "Virvelit", 22: "Irtorummut", 23: "Symbaalit", 35: "Perkussiot", 24: "Kalvot", 25: "Pedaalit", 26: "Telineet", 27: "Muut" } },
  { category: "keys", name: "Kosketinsoittimet", parts: { 29: "Akustiset pianot", 30: "Sähköpianot", 31: "Syntetisaattorit", 122: "Samplerit, modulit", 32: "Muut" } },
  { category: "instruments", name: "Muut instrumentit", parts: { 34: "Muut kielisoittimet", 36: "Jousisoittimet", 37: "Puhaltimet", 38: "Harmonikat", 39: "Muut" } },
  { category: "studio", name: "Mikrofonit", parts: { 51: "Dynaamiset mikrofonit", 123: "Kondensaattorimikrofonit", 54: "Muut" } },
  { category: "studio", name: "PA-laitteet", parts: { 61: "Kaiuttimet", 62: "Mikserit", 63: "Vahvistimet", 64: "Tarvikkeet", 65: "Muut" } },
  { category: "studio", name: "Studio/PC", parts: { 67: "Monitorit, kaiuttimet", 68: "Mikserit, raiturit", 69: "Vahvistimet", 70: "Kuulokkeet", 71: "Digitaalitallentimet", 72: "Tietokoneet", 73: "Äänikortit", 74: "Ohjelmistot", 75: "Muut" } },
  { category: "studio", name: "DJ-kamat", parts: { 77: "Soittimet", 78: "Mikserit", 79: "Kontrollerit", 80: "Muut" } },
  { category: "accessories", name: "Kotelot ja telineet", parts: { 82: "Soitinkotelot", 83: "Laiteräkit ja tarvikkeet", 84: "Kuljetuslaatikot", 85: "Jalustat, telineet", 86: "Muut" } },
  { category: "other", name: "Valo- ja showtekniikka", parts: { 94: "Valot", 95: "Ohjaimet/pöydät", 96: "Tarvikkeet", 97: "Muut" } },
  { category: "other", name: "Hifi", parts: { 99: "Soittimet", 100: "Vahvistimet", 101: "Kaiuttimet", 102: "Muut" } },
  { category: "other", name: "Äänitteet", parts: { 104: "CD", 105: "Vinyylit", 106: "DVD / Bluray", 107: "Muut" } },
  { category: "other", name: "Kirjallisuus", parts: { 109: "Nuotit", 110: "Tabulatuurit", 111: "Muut" } },
  { category: "other", name: "Äänitys- ja livepalvelut", parts: { 113: "Kaupalliset", 114: "Harrasteet", 115: "Muut" } },
  { category: "other", name: "Treenikämpät", parts: { 117: "Vuokrataan", 118: "Halutaan vuokrata", 119: "Muut" } },
  { category: "other", name: "Muille osastoille sopimattomat", parts: { 121: "Muille osastoille sopimattomat" } },
];

const kaksiKitaraa = (path: string, category: CategoryId, name: string): Section =>
  ({ path, category, name, group: "" });

/** In reading order. */
export const SECTIONS: Record<SourceId, Section[]> = {
  muusikoiden: TORI.flatMap(({ category, name: group, parts }) =>
    Object.entries(parts).map(([path, name]) => ({ path, name, group, category }))),
  kaksikitaraa: [
    kaksiKitaraa("sahkokitarat", "electric", "Sähkökitarat"),
    kaksiKitaraa("akustiset-kitarat", "acoustic", "Akustiset kitarat"),
    kaksiKitaraa("bassot", "bass", "Bassot"),
    kaksiKitaraa("ukulelet", "instruments", "Ukulelet"),
    kaksiKitaraa("kosketinsoittimet", "keys", "Kosketinsoittimet"),
    kaksiKitaraa("vahvistimet-", "amps", "Vahvistimet"),
    kaksiKitaraa("kaapit", "amps", "Kaapit"),
    kaksiKitaraa("elementit", "amps", "Elementit"),
    kaksiKitaraa("aktiivikaapit", "studio", "Aktiivikaiuttimet"),
    kaksiKitaraa("efektit-ja-pedaalit", "effects", "Efektit ja pedaalit"),
    kaksiKitaraa("kitaramikrofonit", "parts", "Kitaramikrofonit"),
    kaksiKitaraa("soitinten-osat", "parts", "Soitinten osat"),
    kaksiKitaraa("mikrofonit", "studio", "Mikrofonit"),
    kaksiKitaraa("mikserit-ja-tallentimet", "studio", "Mikserit ja tallentimet"),
    kaksiKitaraa("kuulokkeet", "studio", "Kuulokkeet"),
    kaksiKitaraa("kielet", "accessories", "Kielet"),
    kaksiKitaraa("johdot", "accessories", "Johdot"),
    kaksiKitaraa("soitinlaukut", "accessories", "Soitinlaukut"),
    kaksiKitaraa("hihnat-ja-hihnalukot", "accessories", "Hihnat ja hihnalukot"),
    kaksiKitaraa("telineet-ja-jalustat", "accessories", "Telineet ja jalustat"),
    kaksiKitaraa("plektrat", "accessories", "Plektrat"),
    kaksiKitaraa("tarvikkeet", "accessories", "Tarvikkeet"),
    kaksiKitaraa("nostalgic-art", "other", "Nostalgic Art"),
  ],
};

/** No two sites share a path, so it alone tells the site too. */
export const findSection = (path: string) => Object.values(SECTIONS).flat().find((section) => section.path === path);
