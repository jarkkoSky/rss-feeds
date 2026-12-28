export interface Item {
  title: string;
  /** Also the item's identity, so that a reader never shows it as new twice. */
  url: string;
  description: string;
  /** Whole euros; null when no price is given. */
  price: number | null;
  /** When the site added it, in Unix milliseconds. */
  added?: number;
}

export interface Channel {
  title: string;
  link: string;
  language: string;
}

/** Also leaves out the control characters that XML forbids: one would make the whole feed unreadable. */
export const escape = (text: string) =>
  text.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\u{fffe}\u{ffff}]/gu, "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!);

/** An RSS feed of the items, in the order given. */
export function buildFeed(channel: Channel, list: Item[]): string {
  const items = list.map(({ title, price, url, description, added }) => {
    const html = `${price === null ? "" : `<p>${price} €</p>`}<p>${escape(description)}</p>`;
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
