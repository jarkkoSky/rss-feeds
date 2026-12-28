# rss-feeds

Custom RSS feeds for sites whose own are missing or lacking. One Cloudflare Worker
serves them at [rss-feeds.jarkko92.workers.dev](https://rss-feeds.jarkko92.workers.dev/),
made to fit the free plan.

| Feed | Address | Parameters |
| --- | --- | --- |
| Kaksi Kitaraa | `/sites/kaksikitaraa/rss` | `category` |

The parameter is optional. The front page lists the values and has a form that makes an address.

## Documentation

- [How it works](docs/how-it-works.md)
- [Traffic to the sites](docs/traffic.md)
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
