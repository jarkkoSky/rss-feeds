import { escape } from "./rss.ts";

/** A page that lists the feeds. The links in its head let a feed reader find them from the page's address. */
export function buildPage(feeds: { file: string; title: string }[]): string {
  const link = ({ file, title }: { file: string; title: string }) =>
    `<link rel="alternate" type="application/rss+xml" title="${escape(title)}" href="${file}">`;
  const item = ({ file, title }: { file: string; title: string }) => `<li><a href="${file}">${escape(title)}</a></li>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>RSS feeds</title>
${feeds.map(link).join("\n")}
<style>
:root { color-scheme: light dark; }
body { font: 1.1rem/1.5 system-ui, sans-serif; max-width: 34rem; margin: 3rem auto; padding: 0 1.25rem; }
ul { list-style: none; padding: 0; }
a { display: block; padding: 0.6rem 0; }
</style>
</head>
<body>
<h1>RSS feeds</h1>
<p>Add a feed’s address to your feed reader.</p>
<ul>
${feeds.map(item).join("\n")}
</ul>
</body>
</html>
`;
}
