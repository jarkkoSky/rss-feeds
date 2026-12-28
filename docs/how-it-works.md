# How it works

One Cloudflare Worker reads the sites on a schedule, keeps what it has read in Workers KV, and
makes the feeds from that. It is made to fit Cloudflare's free plan. How much it asks of the
sites is in [traffic.md](traffic.md).

## Kaksi Kitaraa

Every hour, new products are looked for in the shop's sitemap and their pages read, 3 a run, to
stay within the free plan's 10 ms of CPU time. After the first deploy it takes about 10 hours to
fill the feed with the 30 newest products.
