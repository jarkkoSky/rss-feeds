# rss-feeds

Custom RSS feeds for sites whose own are missing or lacking. One Cloudflare Worker
serves them, made to fit the free plan.

| Feed | Address | Parameters |
| --- | --- | --- |
| Muusikoiden.net Tori | `/sites/mnet/rss` | `category`, `province` or `location`, `type` |
| Kaksi Kitaraa | `/sites/kaksikitaraa/rss` | `category` |

All parameters are optional. For example, guitars with 7 or more strings, for sale in Uusimaa:

```
/sites/mnet/rss?category=10&province=Uusimaa&type=sell
```

The Worker's front page lists every value and has a form that makes an address.

## How it works

- **Muusikoiden.net**: its own RSS has no ads for subcategories, so the newest 45 ads
  are read from Tori's list when a feed is asked for. Cloudflare keeps the pages for 15
  minutes. The site shows some visitors a browser check instead, which is not got
  around; the feed then answers 503.
- **Kaksi Kitaraa**: every 10 minutes, new products are looked for in the shop's sitemap
  and their pages read, 3 a run, to stay within the free plan's 10 ms of CPU time.
  What has been read is kept in Workers KV. After the first deploy it takes about 2
  hours to fill the feed, and 8 to know all of the 150 products that it goes by.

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
`src/mnet.ts`, and name it in `src/worker.ts`.
