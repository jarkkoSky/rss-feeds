import type { SourceId } from "../shared/types.ts";
import type { Env } from "./env.ts";
import type { Catalog, CatalogPage, Entry } from "./sources/index.ts";

const HOUR = 3600_000;

interface Position {
  started: number;
  section: number;
  page: number;
}

/** A free-plan run may make 50 requests, database calls included. */
const MAX_PAGES = 5;

/**
 * Walks through a site's categories, a page or a few per run, to know everything on
 * sale and which category it is in. Alerts do not wait for this: they come
 * from the reader's `latest`.
 */
export async function sweep(env: Env, source: SourceId, catalog: Catalog, latest: Map<string, Entry>, now: number) {
  const key = `sweep:${source}`;
  const save = (next: Position) =>
    env.DB.prepare("INSERT OR REPLACE INTO settings VALUES (?, ?)").bind(key, JSON.stringify(next)).run();
  const saved = await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<string>("value");
  let at: Position = saved ? (JSON.parse(saved) as Position) : { started: now, section: 0, page: 1 };
  if (at.section >= catalog.sections.length) {
    if (now - at.started < catalog.every) return;
    at = { started: now, section: 0, page: 1 };
  }

  let read = 0;
  for (let pages = 0; pages < MAX_PAGES && at.section < catalog.sections.length; pages++) {
    // Moved on before reading, so that a page that cannot be read never holds up the rest.
    const next = { ...at, section: at.section + 1, page: 1 };
    await save(next);
    try {
      const page = await readPage(env, source, catalog, at, latest, now);
      read += page.entries.length;
      if (page.more) await save(Object.assign(next, { section: at.section, page: at.page + 1 }));
    } catch (error) {
      // The next round tries this page again.
      console.error("sweep failed", source, catalog.sections[at.section]?.path, at.page, error);
      return;
    }
    if (read >= (catalog.enough ?? 0)) return;
    at = next;
  }
}

async function readPage(
  env: Env, source: SourceId, catalog: Catalog, at: Position, latest: Map<string, Entry>, now: number,
): Promise<CatalogPage> {
  const { path, category } = catalog.sections[at.section]!;
  const page = await catalog.read(path, at.page);
  const rows = page.entries.map((entry) => ({
    ...entry,
    available: entry.available ? 1 : 0,
    first_seen: entry.changed ?? latest.get(entry.id)?.changed ?? now,
  }));
  const statements = [
    env.DB.prepare(
      `INSERT INTO items (source, id, title, description, price, kind, condition, location, url, image, first_seen, available, section, category)
       SELECT ?1, value ->> 'id', value ->> 'title', value ->> 'description', value ->> 'price', value ->> 'kind',
              value ->> 'condition', value ->> 'location', value ->> 'url', value ->> 'image', value ->> 'first_seen',
              value ->> 'available', ?3, ?4
       FROM json_each(?2) WHERE true
       ON CONFLICT DO UPDATE SET title = excluded.title, price = excluded.price, image = excluded.image,
         available = excluded.available, section = iif(?5, excluded.section, coalesce(section, excluded.section)),
         category = iif(?5, excluded.category, coalesce(category, excluded.category)),
         first_seen = iif(?5, excluded.first_seen, first_seen)
       WHERE title <> excluded.title OR price IS NOT excluded.price OR image IS NOT excluded.image
         OR available <> excluded.available OR section IS NULL OR category IS NULL
         OR (?5 AND (section <> excluded.section OR first_seen <> excluded.first_seen))`,
    ).bind(source, JSON.stringify(rows), path, category, page.covers ? 1 : 0),
    // An old ad that is renewed later is not a new find. Fresh ones are left
    // for the next `latest`, in case one appeared after this run read it.
    env.DB.prepare(
      `INSERT INTO seen (source, id) SELECT ?1, value ->> 'id' FROM json_each(?2)
       WHERE value ->> 'first_seen' < ?3 ON CONFLICT DO NOTHING`,
    ).bind(source, JSON.stringify(rows.map(({ id, first_seen }) => ({ id, first_seen }))), now - HOUR),
  ];
  if (page.covers)
    statements.push(
      env.DB.prepare(
        `UPDATE items SET available = 0 WHERE source = ?1 AND section = ?2 AND available = 1 AND first_seen > ?3 AND first_seen < ?4
         AND id NOT IN (SELECT value FROM json_each(?5))`,
      ).bind(source, path, page.covers.from, Math.min(page.covers.to, now), JSON.stringify(page.entries.map(({ id }) => id))),
    );
  await env.DB.batch(statements);
  return page;
}
