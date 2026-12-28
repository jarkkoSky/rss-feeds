# rss-feeds

Custom RSS feeds for sites whose own are missing or lacking. Currently supports Kaksi Kitaraa.
See the feeds and their options at https://rss-feeds.jarkko92.workers.dev

## Traffic

The goal is to not cause excessive traffic to the sites. On a typical day, the feed
takes about as much data from the shop as one visitor looking up one product, as it doesn't
load any pictures.

- Traffic to the sites is the same whether a feed has 1 or 1 million subscribers.
- Each product page is read only once; only the sitemap is checked hourly.

Read more in [Traffic to the sites](docs/traffic.md).

## Documentation

- [How it works](docs/how-it-works.md)
- [Setting up](docs/setting-up.md)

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
