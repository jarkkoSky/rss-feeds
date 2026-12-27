/** What each feed accepts. Both the feeds and the page that describes them go by this. */

export interface Option {
  value: string;
  name: string;
  /** Narrower options under this one. */
  parts?: Option[];
}

export interface Filter {
  name: string;
  meaning: string;
  options: Option[];
}

export interface Feed {
  title: string;
  about: string;
  /** Left off the front page. */
  unlisted?: boolean;
  filters: Filter[];
  /** Pairs of filters that cannot be used together. */
  conflicts?: [string, string][];
  examples: { name: string; query: string }[];
}

export type SiteId = "mnet" | "kaksikitaraa";

/** The chosen filters, with everything that was left open left out. */
export type Chosen = Record<string, string>;

/** The address asked for something that the feed does not have. The message is for the reader of the feed. */
export class BadFilter extends Error {}

const option = (value: string, name = value): Option => ({ value, name });

const group = (value: string, name: string, ...parts: [string, string][]): Option =>
  ({ value, name, parts: parts.map(([value, name]) => option(value, name)) });

// Tori's categories, locations and types, in the site's own words and order.
const TORI: Option[] = [
  group("1", "Akustiset kitarat",
    ["2", "Vasurit"], ["3", "12-kieliset"], ["4", "Teräskieliset"], ["5", "Nailonkieliset"], ["6", "Elektroakustiset"], ["7", "Muut"]),
  group("8", "Sähkökitarat",
    ["9", "Vasurit"], ["10", "7+-kieliset"], ["11", "Baritonit"], ["12", "Muut"]),
  group("13", "Bassot",
    ["14", "Vasurit"], ["15", "Akustiset"], ["16", "5+-kieliset"], ["17", "Muut"]),
  group("18", "Rummut",
    ["20", "Setit"], ["19", "Sähkörummut"], ["21", "Virvelit"], ["22", "Irtorummut"], ["23", "Symbaalit"], ["35", "Perkussiot"], ["24", "Kalvot"], ["25", "Pedaalit"], ["26", "Telineet"], ["27", "Muut"]),
  group("28", "Kosketinsoittimet",
    ["29", "Akustiset pianot"], ["30", "Sähköpianot"], ["31", "Syntetisaattorit"], ["122", "Samplerit, modulit"], ["32", "Muut"]),
  group("33", "Muut instrumentit",
    ["34", "Muut kielisoittimet"], ["36", "Jousisoittimet"], ["37", "Puhaltimet"], ["38", "Harmonikat"], ["39", "Muut"]),
  group("40", "Kitaravahvistimet ja -kaapit",
    ["41", "Kombot"], ["42", "Nupit"], ["43", "Kaapit"], ["44", "Muut"]),
  group("45", "Bassovahvistimet ja -kaapit",
    ["46", "Kombot"], ["47", "Nupit"], ["48", "Kaapit"], ["49", "Muut"]),
  group("87", "Kitara- ja bassovaraosat",
    ["52", "Kitaramikrofonit"], ["53", "Bassomikrofonit"], ["124", "Rungot ja kaulat"], ["90", "Tallat"], ["125", "Virittimet"], ["126", "Plektrasuojat"], ["91", "Kaapelit"], ["92", "Muut"]),
  group("55", "Efektit, pedaalit",
    ["56", "Kitara"], ["57", "Basso"], ["58", "Tarvikkeet"], ["59", "Muut"]),
  group("60", "PA-laitteet",
    ["61", "Kaiuttimet"], ["62", "Mikserit"], ["63", "Vahvistimet"], ["64", "Tarvikkeet"], ["65", "Muut"]),
  group("50", "Mikrofonit",
    ["51", "Dynaamiset mikrofonit"], ["123", "Kondensaattorimikrofonit"], ["54", "Muut"]),
  group("66", "Studio/PC",
    ["67", "Monitorit, kaiuttimet"], ["68", "Mikserit, raiturit"], ["69", "Vahvistimet"], ["70", "Kuulokkeet"], ["71", "Digitaalitallentimet"], ["72", "Tietokoneet"], ["73", "Äänikortit"], ["74", "Ohjelmistot"], ["75", "Muut"]),
  group("76", "DJ-kamat",
    ["77", "Soittimet"], ["78", "Mikserit"], ["79", "Kontrollerit"], ["80", "Muut"]),
  group("81", "Kotelot ja telineet",
    ["82", "Soitinkotelot"], ["83", "Laiteräkit ja tarvikkeet"], ["84", "Kuljetuslaatikot"], ["85", "Jalustat, telineet"], ["86", "Muut"]),
  group("93", "Valo- ja showtekniikka",
    ["94", "Valot"], ["95", "Ohjaimet/pöydät"], ["96", "Tarvikkeet"], ["97", "Muut"]),
  group("98", "Hifi",
    ["99", "Soittimet"], ["100", "Vahvistimet"], ["101", "Kaiuttimet"], ["102", "Muut"]),
  group("103", "Äänitteet",
    ["104", "CD"], ["105", "Vinyylit"], ["106", "DVD / Bluray"], ["107", "Muut"]),
  group("108", "Kirjallisuus",
    ["109", "Nuotit"], ["110", "Tabulatuurit"], ["111", "Muut"]),
  group("112", "Äänitys- ja livepalvelut",
    ["113", "Kaupalliset"], ["114", "Harrasteet"], ["115", "Muut"]),
  group("116", "Treenikämpät",
    ["117", "Vuokrataan"], ["118", "Halutaan vuokrata"], ["119", "Muut"]),
  group("120", "Muille osastoille sopimattomat",
    ["121", "Muille osastoille sopimattomat"]),
];

export const FEEDS: Record<SiteId, Feed> = {
  mnet: {
    title: "Muusikoiden.net Tori",
    // The site refuses Cloudflare, so this works only when run elsewhere. See docs/muusikoiden-net-rss.md.
    unlisted: true,
    about: "The 45 newest ads. They are read from the site when the feed is asked for, at most every 15 minutes.",
    filters: [
      { name: "category", meaning: "Main category, or a subcategory of one", options: TORI },
      {
        name: "province",
        meaning: "Region (maakunta)",
        options: [
          option("Ahvenanmaa"), option("Etelä-Karjala"), option("Etelä-Pohjanmaa"),
          option("Etelä-Savo"), option("Kainuu"), option("Kanta-Häme"), option("Keski-Pohjanmaa"),
          option("Keski-Suomi"), option("Kymenlaakso"), option("Lappi"), option("Pirkanmaa"),
          option("Pohjanmaa"), option("Pohjois-Karjala"), option("Pohjois-Pohjanmaa"),
          option("Pohjois-Savo"), option("Päijät-Häme"), option("Satakunta"), option("Uusimaa"),
          option("Varsinais-Suomi"),
        ],
      },
      {
        name: "location",
        meaning: "Larger area (lääni)",
        options: [
          option("suomi", "Koko Suomi"), option("other", "Ulkomaat"), option("Ahvenanmaa"),
          option("Etelä-Suomen lääni"), option("Itä-Suomen lääni"), option("Lapin lääni"),
          option("Länsi-Suomen lääni"), option("Oulun lääni"),
        ],
      },
      {
        name: "type",
        meaning: "Type of ad",
        options: [
          option("sell", "Myydään"), option("buy", "Ostetaan"), option("exchange", "Vaihdetaan"),
          option("for_rent", "Vuokrataan"), option("want_rent", "Halutaan vuokrata"), option("other", "Muu"),
        ],
      },
    ],
    conflicts: [["province", "location"]],
    examples: [
      { name: "All ads", query: "" },
      { name: "Guitars with 7 or more strings", query: "category=10" },
      { name: "The same, for sale in Uusimaa", query: "category=10&province=Uusimaa&type=sell" },
    ],
  },
  kaksikitaraa: {
    title: "Kaksi Kitaraa",
    about: "The shop's 30 newest products. The shop is checked every 10 minutes. A category's feed has only those among the shop's 150 newest products.",
    filters: [
      {
        name: "category",
        meaning: "The shop's category",
        options: [
          option("sahkokitarat", "Sähkökitarat"), option("akustiset-kitarat", "Akustiset kitarat"),
          option("bassot", "Bassot"), option("ukulelet", "Ukulelet"), option("kosketinsoittimet", "Kosketinsoittimet"),
          option("vahvistimet-", "Vahvistimet"), option("kaapit", "Kaapit"), option("elementit", "Elementit"),
          option("aktiivikaapit", "Aktiivikaiuttimet"), option("efektit-ja-pedaalit", "Efektit ja pedaalit"),
          option("kitaramikrofonit", "Kitaramikrofonit"), option("soitinten-osat", "Soitinten osat"),
          option("mikrofonit", "Mikrofonit"), option("mikserit-ja-tallentimet", "Mikserit ja tallentimet"),
          option("kuulokkeet", "Kuulokkeet"), option("kielet", "Kielet"), option("johdot", "Johdot"),
          option("soitinlaukut", "Soitinlaukut"), option("hihnat-ja-hihnalukot", "Hihnat ja hihnalukot"),
          option("telineet-ja-jalustat", "Telineet ja jalustat"), option("plektrat", "Plektrat"),
          option("tarvikkeet", "Tarvikkeet"), option("nostalgic-art", "Nostalgic Art"),
        ],
      },
    ],
    examples: [
      { name: "All products", query: "" },
      { name: "Electric guitars", query: "category=sahkokitarat" },
    ],
  },
};

/** What Tori's own addresses use for "everything". */
const OPEN = new Set(["", "0", "all"]);

/** Reads the filters from an address's query, "?category=10&type=sell". */
export function readFilters(feed: Feed, search: string): Chosen {
  const names = feed.filters.map(({ name }) => name);
  const chosen: Chosen = {};
  for (const [name, value] of parseQuery(search)) {
    const filter = feed.filters.find((filter) => filter.name === name);
    if (!filter) throw new BadFilter(`There is no parameter "${name}". This feed has: ${names.join(", ")}.`);
    if (OPEN.has(value)) continue;
    if (name in chosen) throw new BadFilter(`"${name}" can be given only once.`);
    if (!nameOf(filter, value)) throw new BadFilter(`"${value}" is not a value of "${name}".${feed.unlisted ? "" : " The front page lists the values."}`);
    chosen[name] = value;
  }
  for (const [one, other] of feed.conflicts ?? [])
    if (one in chosen && other in chosen) throw new BadFilter(`"${one}" and "${other}" cannot be used together.`);
  return chosen;
}

/** The feed's title with what was chosen: "Muusikoiden.net Tori: Sähkökitarat › 7+-kieliset, Uusimaa". */
export function titleFor(feed: Feed, chosen: Chosen): string {
  const names = feed.filters.flatMap((filter) => nameOf(filter, chosen[filter.name]) ?? []);
  return names.length ? `${feed.title}: ${names.join(", ")}` : feed.title;
}

function nameOf({ options }: Filter, value: string | undefined): string | undefined {
  for (const option of options) {
    if (option.value === value) return option.name;
    const part = option.parts?.find((part) => part.value === value);
    if (part) return `${option.name} › ${part.name}`;
  }
  return undefined;
}

/** Also takes a query copied from Tori, which writes "ä" as %E4 and not in UTF-8. */
function parseQuery(search: string): Iterable<[string, string]> {
  try {
    decodeURIComponent(search);
  } catch {
    search = search.replace(/%([89a-f][\da-f])/gi, (_, hex) => encodeURIComponent(String.fromCharCode(parseInt(hex, 16))));
  }
  return new URLSearchParams(search);
}
