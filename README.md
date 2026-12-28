# rss-feeds

Custom RSS feeds for sites whose own are missing or lacking. One Cloudflare Worker
serves them at [rss-feeds.jarkko92.workers.dev](https://rss-feeds.jarkko92.workers.dev/),
made to fit the free plan.

| Feed | Address | Parameters |
| --- | --- | --- |
| Kaksi Kitaraa | `/sites/kaksikitaraa/rss` | `category` |

The parameter is optional. The front page lists the values and has a form that makes an address.

There is no feed for Muusikoiden.net, as the site answers 403 to Cloudflare. It has RSS of its
own, with limits: see [docs/muusikoiden-net-rss.md](docs/muusikoiden-net-rss.md).

## How it works

Every hour, new products are looked for in the shop's sitemap and their pages read,
3 a run, to stay within the free plan's 10 ms of CPU time. What has been read is kept in
Workers KV. After the first deploy it takes about 10 hours to fill the feed with
the 30 newest products.

## Traffic to the shop

About **55 requests and 0.4 MB a day**:

| What | Requests a day | Data a day |
| --- | --- | --- |
| Sitemap, 2 files every hour | 48 | 0.04 MB |
| Pages of new products, each read once | about 5 | 0.4 MB |

It can never be more than 144 requests and about 6 MB a day.

**Users of the feeds add no traffic to the shop's site.** The Worker keeps what it has read in
Workers KV and makes every feed from that, so one user or a thousand is the same to the shop. The
feeds have no pictures, as feed readers would load those from the shop.

How these were measured, and what changes them, is in
[docs/traffic.md](docs/traffic.md).

## Setting up

Every push to `main` is tested and deployed by GitHub Actions. That needs a free
[Cloudflare account](https://dash.cloudflare.com/sign-up) and two repository secrets.

1. In Cloudflare, open **Workers & Pages** once. This gives the account its
   `workers.dev` address. The page also shows your **Account ID**.
2. [Create an API token](https://dash.cloudflare.com/?to=/:account/api-tokens) from
   “Edit Cloudflare Workers”.
3. In this repository, go to **Settings → Secrets and variables → Actions** and add
   `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. Go to **Actions → Test and deploy → Run workflow**. The log of the last step shows
   the address.

## Developing

```sh
nvm use         # Node 22, from .nvmrc
npm install
npm test
npm run dev     # http://localhost:8787
```

To read the shop while developing, open `http://localhost:8787/__scheduled`.

To add a site, describe its feed in `src/filters.ts`, write a reader like
`src/kaksikitaraa.ts`, and name it in `src/worker.ts`.
