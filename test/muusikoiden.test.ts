import { expect, it } from "vitest";
import { parseFeed } from "../worker/sources/muusikoiden.ts";

// Made-up ads in the feed's own format, 2026-12-27.
const ad = (id: number, title: string, description: string) =>
  `<item><title>${title}</title><pubDate>Sun, 27 Dec 2026 12:29:45 +0200</pubDate><link>https://muusikoiden.net/tori/ilmoitus/${id}</link><description>${description}</description><guid isPermaLink="true">https://muusikoiden.net/tori/ilmoitus/${id}</guid></item>`;
const FEED = `<rss><channel><title>Muusikoiden.net Tori</title>
${ad(12, "27.12.2026, Myydään: Fender Telecaster (2008) &amp; laukku (Tampere)", "Siisti &amp;#8220;tele&amp;#8221;.&lt;br&gt;\n&lt;br&gt;\nEi vaihtoja.&lt;p&gt;&lt;b&gt;Hinta:&lt;/b&gt; 1650&amp;euro;")}
${ad(11, "26.12.2026, Ostetaan: Rumpusetti (Oulu)", "Tarjoa.")}
</channel></rss>`;

it("reads ads from the feed, oldest first", async () => {
  const entries = parseFeed(FEED);
  expect(entries.map((entry) => entry.id)).toEqual(["11", "12"]);
  expect(await entries[1]!.load()).toEqual({
    id: "12",
    title: "Fender Telecaster (2008) & laukku",
    description: "Siisti “tele”. Ei vaihtoja.",
    price: 1650,
    kind: "sell",
    condition: "used",
    location: "Tampere",
    url: "https://muusikoiden.net/tori/ilmoitus/12",
    image: null,
    category: null,
  });
  expect(entries[1]!.changed).toBe(Date.UTC(2026, 11, 27, 10, 29, 45));
  expect(await entries[0]!.load()).toMatchObject({ kind: "buy", price: null, location: "Oulu" });
});
