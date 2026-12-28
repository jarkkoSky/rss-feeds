/** What each feed accepts. Both the feeds and the page that describes them go by this. */

export interface Option {
  value: string;
  name: string;
}

export interface Filter {
  name: string;
  meaning: string;
  options: Option[];
}

export interface Feed {
  title: string;
  about: string;
  filters: Filter[];
  examples: { name: string; query: string }[];
}

export type SiteId = "kaksikitaraa";

/** The chosen filters, with everything that was left open left out. */
export type Chosen = Record<string, string>;

/** The address asked for something that the feed does not have. The message is for the reader of the feed. */
export class BadFilter extends Error {}

const option = (value: string, name: string): Option => ({ value, name });

export const FEEDS: Record<SiteId, Feed> = {
  kaksikitaraa: {
    title: "Kaksi Kitaraa",
    about: "The shop's 30 newest products. The shop is checked every hour. A category's feed has only those among these 30.",
    filters: [
      {
        name: "category",
        meaning: "The shop's category",
        options: [
          option("sahkokitarat", "Sähkökitarat"), option("akustiset-kitarat", "Akustiset kitarat"),
          option("vasenkatiset-kitarat", "Vasenkätiset kitarat"),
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

/** Reads the filters from an address's query, "?category=bassot". */
export function readFilters(feed: Feed, search: string): Chosen {
  const chosen: Chosen = {};
  for (const [name, value] of new URLSearchParams(search)) {
    const filter = feed.filters.find((filter) => filter.name === name);
    if (!filter) {
      const names = feed.filters.map(({ name }) => name).join(", ");
      throw new BadFilter(`There is no parameter "${name}". This feed has: ${names}.`);
    }
    if (!value) continue; // "Everything" in the front page's form.
    if (name in chosen) throw new BadFilter(`"${name}" can be given only once.`);
    if (!nameOf(filter, value)) throw new BadFilter(`"${value}" is not a value of "${name}". The front page lists the values.`);
    chosen[name] = value;
  }
  return chosen;
}

/** The feed's title with what was chosen: "Kaksi Kitaraa: Bassot". */
export function titleFor(feed: Feed, chosen: Chosen): string {
  const names = feed.filters.flatMap((filter) => nameOf(filter, chosen[filter.name]) ?? []);
  return names.length ? `${feed.title}: ${names.join(", ")}` : feed.title;
}

const nameOf = ({ options }: Filter, value: string | undefined) => options.find((option) => option.value === value)?.name;
