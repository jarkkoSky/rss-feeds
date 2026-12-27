import { afterEach, expect, it, vi } from "vitest";
import { finnishTime, muusikoiden, parseFeed, parseList } from "../worker/sources/muusikoiden.ts";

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
    section: null,
  });
  expect(entries[1]!.changed).toBe(Date.UTC(2026, 11, 27, 10, 29));
  expect(await entries[0]!.load()).toMatchObject({ kind: "buy", price: null, location: "Oulu" });
});

// The same for Tori's list.
const row = (id: number, kind: string, title: string, price: string, main: number, sub: number) =>
  `<a name="${id}"></a><table class="tori-advert"><tr><td><b>${kind}:</b> <a href="/tori/ilmoitus/${id}">${title}</a></td><td>&nbsp;</td><tr><td><b>Ilmoittaja:</b> <a href="/jasenet/1">x</a><br><b>Lisätty:</b> 27.12.2026 12:${id}<br><b>Voimassa:</b> 24.02.2027<br></td><td></td><tr><td colspan=2><img src="/dyn/tori/9${id}-q.jpg" class="tori-thumb"><font class="msg">Siisti &quot;kitara&quot;.<br /><br />Ei vaihtoja</font>${price && `<br><br><b>Hinta:</b> ${price} &euro;`}<br></td><tr><td><b>Osasto:</b> <a href="./?category=${main}">Sähkökitarat</a> &rsaquo; <a href="./?category=${sub}">7+-kieliset</a><br><b>Paikkakunta:</b> Porvoo (Etelä-Suomen lääni)<br></td></table><br>`;
const list = (rows: string[], count: number) =>
  `<title>Sähkökitarat &middot; Tori &middot; Muusikoiden.net</title><b>Ilmoitukset 1&ndash;15</b> (${count})${rows.join("")}`;
const ROWS = [row(29, "Myydään", "Ibanez &amp; laukku", "1 650", 8, 10), row(28, "Ostetaan", "Kitara", "", 8, 12)];

it("reads ads from a page of the list, with subcategory and picture", () => {
  const page = parseList(list(ROWS, 40), 1);
  expect(page.entries[0]).toEqual({
    id: "29",
    title: "Ibanez & laukku",
    description: 'Siisti "kitara". Ei vaihtoja',
    price: 1650,
    kind: "sell",
    condition: "used",
    location: "Porvoo",
    url: "https://muusikoiden.net/tori/ilmoitus/29",
    image: "https://muusikoiden.net/dyn/tori/929-q.jpg",
    section: "10",
    changed: Date.UTC(2026, 11, 27, 10, 29),
    available: true,
  });
  expect(page.entries[1]).toMatchObject({ kind: "buy", price: null, section: "12", location: "Porvoo" });
  expect(page).toMatchObject({ more: true, covers: { from: Date.UTC(2026, 11, 27, 10, 28), to: Infinity } });
  expect(parseList(list(ROWS, 17), 2)).toMatchObject({ more: false, covers: { from: 0, to: Date.UTC(2026, 11, 27, 10, 29) } });
});

it("takes an empty subcategory as empty, but not a page it cannot read", () => {
  expect(parseList(list([], 0), 1)).toMatchObject({ entries: [], more: false });
  expect(() => parseList(list([], 40), 1)).toThrow();
  expect(() => parseList("<title>Tarkistetaan selainta</title>", 1)).toThrow();
});

it("knows Finnish winter and summer time", () => {
  expect(finnishTime("29.03.2026 02:59")).toBe(Date.UTC(2026, 2, 29, 0, 59));
  expect(finnishTime("29.03.2026 04:00")).toBe(Date.UTC(2026, 2, 29, 1, 0));
  expect(finnishTime("01.07.2026 12:00")).toBe(Date.UTC(2026, 6, 1, 9, 0));
  expect(finnishTime("25.10.2026 04:00")).toBe(Date.UTC(2026, 9, 25, 2, 0));
});

afterEach(() => vi.unstubAllGlobals());

it("looks up subcategories in the list only for ads that are new", async () => {
  const asked: string[] = [];
  const latin = (text: string) => Buffer.from(text, "latin1");
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    return new Response(latin(url.includes("/rss/") ? FEED : list([row(12, "Myydään", "Telecaster", "1650", 8, 9)], 5000)));
  });
  const entries = await muusikoiden.latest();
  expect(asked).toHaveLength(1);
  expect(await entries[1]!.load()).toMatchObject({ id: "12", category: "electric", section: "9" });
  expect(asked).toHaveLength(2);
  // Too old to be on the front pages: the feed's own text will do.
  expect(await entries[0]!.load()).toMatchObject({ id: "11", title: "Rumpusetti", section: null });
  expect(asked.at(-1)).toBe("https://muusikoiden.net/tori/?category=0&offset=45");
});
