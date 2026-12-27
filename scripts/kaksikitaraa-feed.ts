// Writes an RSS feed of the shop's newest products: node scripts/kaksikitaraa-feed.ts <file>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { argv } from "node:process";
import { kaksiKitaraa } from "../worker/sources/kaksikitaraa.ts";
import { buildFeed, type Product } from "./rss.ts";

const SIZE = 30;

const file = argv[2];
if (!file) throw new Error("Give the file to write.");

// The shop lists its products in the order they were added.
const newest = (await kaksiKitaraa.latest()).slice(-SIZE).reverse();
if (newest.length === 0) throw new Error("No products found. The shop's site may have changed.");

if (existsSync(file) && readFileSync(file, "utf8").includes(`/tuote/${newest[0]!.id}</guid>`)) {
  console.log("Nothing new.");
} else {
  const products: Product[] = [];
  for (const { changed, load } of newest) {
    const listing = await load();
    if (listing) products.push({ ...listing, added: changed });
  }
  writeFileSync(file, buildFeed(products));
  console.log(`Wrote ${products.length} products, the newest being ${products[0]?.title}.`);
}
