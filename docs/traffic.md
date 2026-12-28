# Traffic to the sites

How much the Worker asks of the sites it reads:

| Site | Requests a day | Data a day | At most a day |
| --- | --- | --- | --- |
| [Kaksi Kitaraa](#kaksi-kitaraa) | about 55 | 0.4 MB | 144 requests, 6 MB |

**Users of the feeds add no traffic to the sites**, however many there are. The Worker keeps what
it has read in Workers KV, and makes every feed from that. The feeds have no pictures, as feed
readers would load those from the sites. Only opening an item's link goes to its site.

The requests can be told by their `User-Agent`, `rss-feeds/1.0 (personal feeds)`.

## Kaksi Kitaraa

Sizes are gzipped, as measured on 28 December 2026.

About **55 requests and 0.4 MB a day**, or 1,600 requests and 13 MB a month. Most of the
requests are for the sitemap, and most of the data is product pages.

| What | Requests | Size | A day |
| --- | --- | --- | --- |
| Sitemap, every hour | 2 a run | 1.5 kB a run | 48 requests, 0.04 MB |
| Page of a new product, once each | 1 a product | at most 80 kB | about 5 requests, 0.4 MB |

- **The sitemap** is an index and a file for every 500 products. Only the index and the last
  file are read, and the file before it when the last one has under 30 products. The shop
  sends no `ETag` or `Last-Modified` to ask by whether they have changed.
- **It grows** as the last file fills up. The shop had 1,035 products, so only 35 in the last
  file. A full one is about 14 kB, which makes 0.3 MB a day. Then a new file is started.
- **New products:** the newest 150 were added in 32 days, about 5 a day. The most in one day
  was 22. When one of the 30 newest leaves the sitemap, an older one takes its place, and
  its page is read too if it is not known. Reading stops at the product's name, about 90% into the page.
- **At most** 6 requests a run, one after another: 144 requests and about 6 MB a day. That
  would take 3 new pages on every run. A page that cannot be read is tried again on
  later runs, after the new ones, so one broken page adds up to 24 requests a day. One that is
  missing is given up after 24 tries.
- **The first fill** reads 30 pages, about 2.4 MB, over 10 hours. It happens again only if the
  store is emptied.

The shop's `robots.txt` allows the addresses that are read.

The numbers follow from the schedule in `wrangler.jsonc`, and `PER_RUN`, `MAX_TRIES` and `KNOWN` in
`src/kaksikitaraa.ts`.
