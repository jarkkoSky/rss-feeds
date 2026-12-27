export interface Product {
  title: string;
  /** Also the item's identity, so that a reader never shows it as new twice. */
  url: string;
  description: string;
  /** Whole euros; null when the shop gives no price. */
  price: number | null;
  image: string | null;
  /** The shop's own categories that it is in. */
  sections: string[];
  /** When the shop added it, in Unix milliseconds. */
  added?: number;
}

export interface Channel {
  title: string;
  link: string;
  language: string;
}

export const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!);

/** An RSS feed of the products, in the order given. */
export function buildFeed(channel: Channel, products: Product[]): string {
  const items = products.map(({ title, price, url, image, description, added }) => {
    const html = [
      image && `<p><img src="${escape(image)}" alt=""></p>`,
      price !== null && `<p>${price} €</p>`,
      `<p>${escape(description)}</p>`,
    ].filter(Boolean).join("");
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
<title>${escape(channel.title)}</title>
<link>${escape(channel.link)}</link>
<description>${escape(channel.title)}</description>
<language>${channel.language}</language>
${items.join("\n")}
</channel>
</rss>
`;
}
