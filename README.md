# Hakuvahti

Watches online marketplaces and sends a push notification to your phone when a
new listing matches what you are looking for.

One Cloudflare Worker does everything: it serves the React app, answers its
Express API, and checks the sites every 10 minutes. Data is in a D1 database.
It is made to fit Cloudflare's free plan.

| Site | How it is read |
| --- | --- |
| Kaksi Kitaraa | New products come from the shop's sitemap, and their details from the product page. Once a day the category pages are read, one per check, for prices and what is sold out. |
| Muusikoiden.net | New ads come from Tori's RSS feed, and their subcategories and pictures from the front pages of Tori's list. Over about a day, a few pages per check, the whole list is read by subcategory for older ads and for what is gone. The site shows some visitors a browser check instead, which this app does not try to get past; Settings in the app then shows the site as failing. |

## Kaksi Kitaraa as an RSS feed

No feed was found on the shop's own site, so
`.github/workflows/feed.yml` makes two: its 30 newest products, and its 30
newest electric guitars. They work without Cloudflare. Add either
address to any feed reader:

```
https://raw.githubusercontent.com/jarkkoSky/hakuvahti/feed/kaksikitaraa.xml
https://raw.githubusercontent.com/jarkkoSky/hakuvahti/feed/kaksikitaraa-electric-guitars.xml
```

GitHub looks for new products about twice an hour. The files are kept on the
`feed` branch. GitHub pauses scheduled workflows in a public repository after 60
days without activity; they are turned on again under **Actions**.

## Setting up

Every push to `main` is tested and deployed by GitHub Actions. That needs a free
[Cloudflare account](https://dash.cloudflare.com/sign-up) and three
repository secrets.

1. In Cloudflare, open **Workers & Pages** once. This gives the account its
   `workers.dev` address. The page also shows your **Account ID**.
2. [Create an API token](https://dash.cloudflare.com/?to=/:account/api-tokens)
   from “Edit Cloudflare Workers”, and add the permission **D1: Edit** to it.
3. In this repository, go to **Settings → Secrets and variables → Actions** and add:
   - `CLOUDFLARE_API_TOKEN`: the token
   - `CLOUDFLARE_ACCOUNT_ID`: the account ID
   - `APP_PASSWORD`: a password you make up for signing in, at least 12 characters
4. Go to **Actions → Test and deploy → Run workflow**. The log of the last step
   shows the app's address.

On the iPhone, open the address in Safari, choose **Share → Add to Home Screen**,
open the app from its icon, sign in, and turn on notifications under Settings.
iOS allows web push only for apps on the Home Screen.

Changing `APP_PASSWORD` and deploying again signs every device out.

## Developing

```sh
nvm use            # Node 22, from .nvmrc
npm install
echo 'PASSWORD=dev' > .dev.vars
npm run db:local
npm run build
npm run dev:server   # the Worker, at http://localhost:8787
npm run dev          # the interface with live reload, in another terminal
npm test
```

To check a site at once, open
`http://localhost:8787/cdn-cgi/handler/scheduled?cron=*/10+*+*+*+*`, with the
site's cron from `wrangler.jsonc`.

To add a site, name it in `shared/types.ts`, write its reader in
`worker/sources/`, and give it a cron of its own in `worker/sources/index.ts`
and `wrangler.jsonc`.
