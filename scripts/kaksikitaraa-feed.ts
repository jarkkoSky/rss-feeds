// Writes RSS feeds of the shop's newest products: node scripts/kaksikitaraa-feed.ts <folder>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { argv } from "node:process";
import { kaksiKitaraa } from "../worker/sources/kaksikitaraa.ts";
import { buildFeed, type Product } from "./rss.ts";

/** How many of the newest products to know, so that the narrower feed fills up too. */
const KNOWN = 150;
const FEED_SIZE = 30;

const FEEDS = [
  { file: "kaksikitaraa.xml", title: "Kaksi Kitaraa: new products", includes: () => true },
  {
    file: "kaksikitaraa-electric-guitars.xml",
    title: "Kaksi Kitaraa: new electric guitars",
    includes: ({ category }: Product) => category === "electric",
  },
];

const folder = argv[2];
if (!folder) throw new Error("Give the folder to write to.");

// Product pages read earlier, by id; null for one that was gone. Each is read only once.
const store = join(folder, "products.json");
const known: Record<string, Product | null> = existsSync(store) ? JSON.parse(readFileSync(store, "utf8")) : {};

// The shop lists its products in the order they were added.
const newest = (await kaksiKitaraa.latest()).slice(-KNOWN).reverse();
if (newest.length === 0) throw new Error("No products found. The shop's site may have changed.");

const kept: typeof known = {};
for (const { id, changed, load } of newest) {
  const listing = id in known ? known[id]! : await load();
  kept[id] = listing && { added: changed, ...listing };
}
writeFileSync(store, `${JSON.stringify(kept, null, 1)}\n`);

const products = Object.values(kept).filter((product) => product !== null);
for (const { file, title, includes } of FEEDS) {
  const chosen = products.filter(includes).slice(0, FEED_SIZE);
  writeFileSync(join(folder, file), buildFeed(title, chosen));
  console.log(`${file}: ${chosen.length} products, the newest being ${chosen[0]?.title}`);
}
