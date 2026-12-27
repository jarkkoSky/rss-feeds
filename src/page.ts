import { type Feed, FEEDS, type Filter, type Option } from "./filters.ts";
import { escape } from "./rss.ts";

const address = (site: string, query = "") => `/sites/${site}/rss${query && `?${query}`}`;

/** The front page: the feeds, what they accept, and a form that makes an address. */
export function buildPage(): string {
  const feeds = Object.entries(FEEDS).filter(([, { unlisted }]) => !unlisted);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>RSS feeds</title>
${feeds.map(([site, { title }]) => `<link rel="alternate" type="application/rss+xml" title="${escape(title)}" href="${address(site)}">`).join("\n")}
<style>
:root { color-scheme: light dark; }
body { font: 1.05rem/1.5 system-ui, sans-serif; max-width: 44rem; margin: 3rem auto; padding: 0 1.25rem; }
section { margin-top: 3rem; }
code { font-size: 0.9em; overflow-wrap: anywhere; }
table { border-collapse: collapse; width: 100%; }
th, td { text-align: left; vertical-align: top; padding: 0.5rem 0.75rem 0.5rem 0; border-top: 1px solid #8884; }
summary { cursor: pointer; }
details ul { margin: 0.25rem 0; padding-left: 1.25rem; }
form { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); align-items: end; }
label { display: grid; gap: 0.25rem; }
select, button { font: inherit; padding: 0.4rem; width: 100%; min-width: 0; }
.address { display: flex; gap: 0.75rem; align-items: center; margin-top: 0.75rem; }
.address code { flex: 1; }
.address button { width: auto; }
</style>
</head>
<body>
<h1>RSS feeds</h1>
<p>Add a feed’s address to your feed reader. Every parameter is optional, and they can be combined.</p>
${feeds.map(([site, feed]) => section(site, feed)).join("\n")}
<section>
<h2>When a feed does not work</h2>
<table>
<tr><th>400</th><td>A parameter or its value is wrong. The answer says which.</td></tr>
<tr><th>404</th><td>There is no feed at that address.</td></tr>
<tr><th>503</th><td>The site could not be read just now. Feed readers try again by themselves.</td></tr>
</table>
</section>
<script>
for (const form of document.forms) {
  const box = form.nextElementSibling;
  const [code, copy] = box.children;
  const update = () => {
    const query = new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
    code.textContent = form.action + (query.size ? "?" + query : "");
  };
  form.addEventListener("change", ({ target }) => {
    if (target.value && target.dataset.not) form.elements[target.dataset.not].value = "";
    update();
  });
  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(code.textContent);
    copy.textContent = "Copied";
    setTimeout(() => (copy.textContent = "Copy"), 1500);
  });
  box.hidden = false;
  update();
}
</script>
</body>
</html>
`;
}

function section(site: string, feed: Feed): string {
  const conflicts = (feed.conflicts ?? []).map(([one, other]) =>
    `<p><code>${one}</code> and <code>${other}</code> cannot be used together.</p>`);
  return `<section>
<h2>${escape(feed.title)}</h2>
<p><code>${address(site)}</code></p>
<p>${escape(feed.about)}</p>
<h3>Parameters</h3>
<table>
<tr><th>Name</th><th>Meaning</th><th>Values</th></tr>
${feed.filters.map(row).join("\n")}
</table>
${conflicts.join("\n")}
<h3>Examples</h3>
<ul>
${feed.examples.map(({ name, query }) => `<li>${escape(name)}:<br><a href="${escape(address(site, query))}"><code>${escape(address(site, query))}</code></a></li>`).join("\n")}
</ul>
<h3>Make an address</h3>
<form action="${address(site)}">
${feed.filters.map((filter) => select(filter, feed)).join("\n")}
<button>Open the feed</button>
</form>
<div class="address" hidden><code></code><button type="button">Copy</button></div>
</section>`;
}

const row = ({ name, meaning, options }: Filter) =>
  `<tr><td><code>${name}</code></td><td>${escape(meaning)}</td><td>${
    options.length > 6 ? `<details><summary>Show all</summary>${values(options)}</details>` : values(options)
  }</td></tr>`;

const values = (options: Option[]): string =>
  `<ul>${options.map(({ value, name, parts }) =>
    `<li><code>${escape(value)}</code>${name === value ? "" : ` ${escape(name)}`}${parts ? values(parts) : ""}</li>`).join("")}</ul>`;

function select({ name, options }: Filter, { conflicts = [] }: Feed): string {
  const other = conflicts.find((pair) => pair.includes(name))?.find((one) => one !== name);
  const choice = ({ value, name }: Option, indent = "") => `<option value="${escape(value)}">${indent}${escape(name)}</option>`;
  return `<label><code>${name}</code><select name="${name}"${other ? ` data-not="${other}"` : ""}><option value="">Everything</option>${
    options.map((option) => choice(option) + (option.parts ?? []).map((part) => choice(part, "&nbsp;&nbsp;&nbsp;")).join("")).join("")
  }</select></label>`;
}
