// Writes the feeds: node src/main.ts <folder>
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { argv } from "node:process";
import { fetchText } from "./fetch.ts";
import { listProducts, loadProduct, SHOP } from "./kaksikitaraa.ts";
import { buildPage } from "./page.ts";
import { buildFeed, type Product } from "./rss.ts";

/** Where the feeds are published. */
const SITE = "https://jarkkosky.github.io/rss-feeds";

/** How many of the newest products to know, so that the narrower feeds fill up too. */
const KNOWN = 150;
const FEED_SIZE = 30;

/** `section` is the last part of a category's address in the shop: /tuoteryhma/sahkokitarat. */
const FEEDS: { file: string; title: string; section?: string }[] = [
  { file: "kaksikitaraa.xml", title: "Kaksi Kitaraa: new products" },
  { file: "kaksikitaraa-electric-guitars.xml", title: "Kaksi Kitaraa: new electric guitars", section: "sahkokitarat" },
];

const folder = argv[2];
if (!folder) throw new Error("Give the folder to write to.");

// Product pages read earlier, by id; null for one that was gone. They are published
// next to the feeds, so that the next run need not read them again. Without the
// file, everything is just read anew.
const known: Record<string, Product | null> = JSON.parse((await fetchText(`${SITE}/products.json`)) ?? "{}");

const kept: typeof known = {};
let read = 0;
for (const entry of (await listProducts()).slice(-KNOWN).reverse()) {
  if (!(entry.id in known)) read++;
  kept[entry.id] = entry.id in known ? known[entry.id]! : await loadProduct(entry);
}
console.log(`Read ${read} new product pages.`);
writeFileSync(join(folder, "products.json"), `${JSON.stringify(kept, null, 1)}\n`);

const products = Object.values(kept).filter((product) => product !== null);
for (const { file, title, section } of FEEDS) {
  const chosen = products.filter((product) => !section || product.sections.includes(section)).slice(0, FEED_SIZE);
  writeFileSync(join(folder, file), buildFeed({ title, link: `${SHOP}/`, language: "fi" }, chosen));
  console.log(`${file}: ${chosen.length} products, the newest being ${chosen[0]?.title}`);
}
writeFileSync(join(folder, "index.html"), buildPage(FEEDS));
