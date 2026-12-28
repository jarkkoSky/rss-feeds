# Setting up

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
