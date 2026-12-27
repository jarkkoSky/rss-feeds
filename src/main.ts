// Writes the feeds: node src/main.ts <folder>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { argv } from "node:process";
import { listProducts, loadProduct, SHOP } from "./kaksikitaraa.ts";
import { buildPage } from "./page.ts";
import { buildFeed, type Product } from "./rss.ts";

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

// Product pages read earlier, by id; null for one that was gone. Each is read only once.
const store = join(folder, "products.json");
const known: Record<string, Product | null> = existsSync(store) ? JSON.parse(readFileSync(store, "utf8")) : {};

const kept: typeof known = {};
for (const entry of (await listProducts()).slice(-KNOWN).reverse())
  kept[entry.id] = entry.id in known ? known[entry.id]! : await loadProduct(entry);
writeFileSync(store, `${JSON.stringify(kept, null, 1)}\n`);

const products = Object.values(kept).filter((product) => product !== null);
for (const { file, title, section } of FEEDS) {
  const chosen = products.filter((product) => !section || product.sections.includes(section)).slice(0, FEED_SIZE);
  writeFileSync(join(folder, file), buildFeed({ title, link: `${SHOP}/`, language: "fi" }, chosen));
  console.log(`${file}: ${chosen.length} products, the newest being ${chosen[0]?.title}`);
}
writeFileSync(join(folder, "index.html"), buildPage(FEEDS));
