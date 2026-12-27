import type { Listing } from "../shared/types.ts";

export type Product = Listing & { added?: number };

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!);

/** An RSS feed of the shop's products, in the order given. */
export function buildFeed(title: string, products: Product[]): string {
  const items = products.map(({ title, price, url, image, description, added }) => {
    const html = [
      image && `<p><img src="${escape(image)}" alt=""></p>`,
      price !== null && `<p>${price} €</p>`,
      `<p>${escape(description)}</p>`,
    ].filter(Boolean).join("");
    // The address is the item's identity, so that a reader never shows it as new twice.
    return `<item>
<title>${escape(price === null ? title : `${title} · ${price} €`)}</title>
<link>${escape(url)}</link>
<guid isPermaLink="true">${escape(url)}</guid>${added ? `\n<pubDate>${new Date(added).toUTCString()}</pubDate>` : ""}
<description>${escape(html)}</description>
</item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
<title>${escape(title)}</title>
<link>https://www.kaksikitaraa.com/</link>
<description>The newest products in the shop, collected by Hakuvahti.</description>
<language>fi</language>
${items.join("\n")}
</channel>
</rss>
`;
}
