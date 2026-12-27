# rss-feeds

Custom RSS feeds for sites that have none. GitHub Actions makes them, so there is
no server to run.

| Feed | Address |
| --- | --- |
| Kaksi Kitaraa: new products | `https://raw.githubusercontent.com/jarkkoSky/rss-feeds/feed/kaksikitaraa.xml` |
| Kaksi Kitaraa: new electric guitars | `https://raw.githubusercontent.com/jarkkoSky/rss-feeds/feed/kaksikitaraa-electric-guitars.xml` |

Add an address to any feed reader. Each feed has the 30 newest products, with
price, picture and description.

## How it works

`.github/workflows/feeds.yml` looks for new products every 30 minutes, though
GitHub can run it late. New products come from the shop's sitemap, and their
details from the product page, which is read once. The feeds are kept on the
`feed` branch, along with `products.json`, which holds what has been read.

GitHub pauses scheduled workflows in a public repository after 60 days without
activity. They are turned on again under **Actions**.

## Developing

```sh
nvm use         # Node 22, from .nvmrc
npm install
npm test
npm run feeds   # writes the feeds to out/; the first run takes a few minutes
```

To add a feed for another of the shop's categories, add a line to `FEEDS` in
`src/main.ts`. A new site needs a reader like `src/kaksikitaraa.ts`.
