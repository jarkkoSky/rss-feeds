# rss-feeds

Custom RSS feeds for sites whose own are missing or lacking. Documentation on the feeds and what sites are supported can be found from https://rss-feeds.jarkko92.workers.dev

## Traffic

Goal is to not cause excessive traffic to the sites.
- Traffic to the site is the same whether the feed has 1 or 1 million subscribers.
- All data is cached so entries are only read once.

Read more in docs [Traffic to the sites](docs/traffic.md)

TL;DR Creating RSS feed causes less traffic than normal user navigating around the shop.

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
