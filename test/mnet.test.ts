import assert from "node:assert/strict";
import { test } from "node:test";
import { finnishTime, listAds, listUrl, parseList } from "../src/mnet.ts";

// Cut down from a real page of Tori's list, 2026-12-27, with made-up people.
const ad = (id: number, { type = "Myydään", price = "1 650" } = {}) =>
  `<a name="${id}"></a><table class="tori-advert"><tr><td><b>${type}:</b> <a href="/tori/ilmoitus/${id}">Ibanez RG &amp; laukku</a></td><td>&nbsp;</td><tr><td><b>Ilmoittaja:</b> <a href="/jasenet/1">Myyjä</a><span class="light hide400"> (#1)</span><br><b>Lisätty:</b> 21.12.2026 12:50<br><b>Voimassa:</b> 04.01.2027<br></td><td></td><tr><td colspan=2><div class="tori-image-div"><a href="/dyn/tori/9${id}.jpg"><picture><source srcset="/dyn/tori/9${id}-q.webp" type="image/webp"><img src="/dyn/tori/9${id}-q.jpg" class="tori-thumb"></picture></a></div><font class="msg">Siisti &quot;kitara&quot;.<br /><br />Speksit: <a href="https://example.com/" class="link">https://example.com/</a></font><br>${price && `<br><b>Hinta:</b> ${price} &euro;<br>`}</td><tr><td><b>Osasto:</b> <a href="./?category=8">Sähkökitarat</a> &rsaquo; <a href="./?category=10">7+-kieliset</a><br><b>Paikkakunta:</b> Porvoo (Etelä-Suomen lääni)<br><b>Sähköposti:</b> &#109;yyja<font class="hidden">x</font>@example.com<br><b>Puhelin:</b> 040 1234567<br></td></table><br>`;
const list = (ads: string[], count: number) =>
  `<title>7+-kieliset &middot; Sähkökitarat &middot; Tori &middot; Muusikoiden.net</title><b>Ilmoitukset 1&ndash;15</b> (${count})${ads.join("")}`;

test("reads ads, without the seller's name and contact details", () => {
  const { items, more } = parseList(list([ad(21), ad(20, { type: "Ostetaan", price: "" })], 40), 1);
  assert.deepEqual(items[0], {
    title: "Myydään: Ibanez RG & laukku (Porvoo)",
    url: "https://muusikoiden.net/tori/ilmoitus/21",
    description: 'Siisti "kitara".\n\nSpeksit: https://example.com/',
    price: 1650,
    image: "https://muusikoiden.net/dyn/tori/921-q.jpg",
    added: Date.UTC(2026, 11, 21, 10, 50),
  });
  assert.equal(items[1]!.title, "Ostetaan: Ibanez RG & laukku (Porvoo)");
  assert.equal(items[1]!.price, null);
  assert.equal(more, true);
  assert.doesNotMatch(JSON.stringify(items), /Myyjä|example\.com"|040|@/);
});

test("takes an empty category as empty, but not a page it cannot read", () => {
  assert.deepEqual(parseList(list([], 0), 1), { items: [], more: false });
  assert.throws(() => parseList(list([], 40), 1), /cannot be read/);
  assert.throws(() => parseList(list(['<table class="tori-advert">?'], 1), 1), /cannot be read/);
  assert.throws(() => parseList("<title>Tarkistetaan selainta</title>", 1), /did not send/);
});

test("writes addresses in the site's own encoding", () => {
  assert.equal(listUrl({}), "https://muusikoiden.net/tori/?category=0");
  assert.equal(listUrl({ category: "10", province: "Päijät-Häme" }, 2),
    "https://muusikoiden.net/tori/?category=10&province=P%E4ij%E4t-H%E4me&offset=15");
  assert.equal(listUrl({ location: "Etelä-Suomen lääni" }),
    "https://muusikoiden.net/tori/?category=0&location=Etel%E4-Suomen%20l%E4%E4ni");
});

test("reads up to three pages, each ad once", async (t) => {
  const asked: string[] = [];
  let count = 100;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    asked.push(url);
    // The last ad of a page is again the first of the next one.
    return new Response(Buffer.from(list([ad(50 - asked.length), ad(49 - asked.length)], count), "latin1"));
  });
  const ads = await listAds({ category: "10" });
  assert.deepEqual(ads.map(({ url }) => url.slice(-2)), ["49", "48", "47", "46"]);
  assert.equal(ads[0]!.title, "Myydään: Ibanez RG & laukku (Porvoo)");
  assert.deepEqual(asked.map((url) => url.split("&")[1]), [undefined, "offset=15", "offset=30"]);
  asked.length = 0;
  count = 2;
  await listAds({});
  assert.equal(asked.length, 1);
});

test("knows Finnish winter and summer time", () => {
  assert.equal(finnishTime("29.03.2026 02:59"), Date.UTC(2026, 2, 29, 0, 59));
  assert.equal(finnishTime("29.03.2026 04:00"), Date.UTC(2026, 2, 29, 1, 0));
  assert.equal(finnishTime("01.07.2026 12:00"), Date.UTC(2026, 6, 1, 9, 0));
  assert.equal(finnishTime("25.10.2026 04:00"), Date.UTC(2026, 9, 25, 2, 0));
  assert.equal(finnishTime("?"), undefined);
});
