# Muusikoiden.net's own RSS

What Tori's feed can and cannot do, as tested on 27 December 2026.

```
https://muusikoiden.net/extra/rss/tori.php               all ads
https://muusikoiden.net/extra/rss/tori.php?category=8    one main category
```

An ad has its date, type, title and place in the title ("27.12.2026, Myydään: … (Vantaa)"),
and its text and price in the description.

## Limitations

- **Subcategories are empty.** The feed gets the right title but has no ads, though the
  site lists some. All nine tried were empty: 4, 9, 10, 11, 12, 16, 41, 56 and 121. It looks like a
  fault in the site: `category=10` (7+-kieliset) gave 0 ads when the site had 38.
- **Location and type cannot be chosen.** `province`, `location` and `type` work on
  Tori's pages, but the feed ignores them.
- **At most 250 ads**, and `offset` does not give more. That was about a day of all ads, or a
  week of electric guitars. Smaller categories had ads from two months.
- **No subcategory and no picture** in the ads, so a reader cannot filter by subcategory.
- **An unknown number gives all ads.** `category=99999` is the same as no category.

## Main categories

| `category` | Name |
| --- | --- |
| 1 | Akustiset kitarat |
| 8 | Sähkökitarat |
| 13 | Bassot |
| 18 | Rummut |
| 28 | Kosketinsoittimet |
| 33 | Muut instrumentit |
| 40 | Kitaravahvistimet ja -kaapit |
| 45 | Bassovahvistimet ja -kaapit |
| 87 | Kitara- ja bassovaraosat |
| 55 | Efektit, pedaalit |
| 60 | PA-laitteet |
| 50 | Mikrofonit |
| 66 | Studio/PC |
| 76 | DJ-kamat |
| 81 | Kotelot ja telineet |
| 93 | Valo- ja showtekniikka |
| 98 | Hifi |
| 103 | Äänitteet |
| 108 | Kirjallisuus |
| 112 | Äänitys- ja livepalvelut |
| 116 | Treenikämpät |
| 120 | Muille osastoille sopimattomat |

## Following a subcategory anyway

- Subscribe to its main category, and filter by words in the title or text in a feed
  reader that can. For 7-string guitars: `category=8` and words like "7-kielinen",
  "7-string" and "seiska". Ads that give only the model, such as "Esp LTD SC-607", are missed.
- Run this project on a home connection, and use `/sites/mnet/rss?category=10`.
- Ask the site to fix the subcategories: <https://muusikoiden.net/extra/palaute.php>.
