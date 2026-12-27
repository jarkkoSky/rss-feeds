import type { SourceId } from "../shared/types.ts";
import { incompleteIds } from "./db.ts";
import type { Env } from "./env.ts";
import type { Catalog, Entry } from "./sources/index.ts";

const HOUR = 3600_000;

interface Position {
  started: number;
  section: number;
  page: number;
}

/**
 * Walks through a site's categories, one page per run, to know everything on
 * sale and which category it is in. Alerts do not wait for this: they come
 * from the reader's `latest`.
 */
export async function sweep(env: Env, source: SourceId, catalog: Catalog, latest: Map<string, Entry>, now: number) {
  const key = `sweep:${source}`;
  const saved = await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<string>("value");
  let at: Position = saved ? (JSON.parse(saved) as Position) : { started: now, section: 0, page: 1 };
  if (at.section >= catalog.sections.length) {
    if (now - at.started < catalog.every) return;
    at = { started: now, section: 0, page: 1 };
  }

  const save = (next: Position) =>
    env.DB.prepare("INSERT OR REPLACE INTO settings VALUES (?, ?)").bind(key, JSON.stringify(next)).run();
  // Moved on before reading, so that a page that cannot be read never holds up the rest.
  await save({ ...at, section: at.section + 1, page: 1 });
  const { path, category } = catalog.sections[at.section]!;
  try {
    const missing = (ids: string[]) => incompleteIds(env.DB, source, ids);
    const page = await catalog.read(path, at.page, missing);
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
           available = excluded.available, section = coalesce(section, excluded.section),
           category = coalesce(category, excluded.category)
         WHERE title <> excluded.title OR price IS NOT excluded.price OR image IS NOT excluded.image
           OR available <> excluded.available OR section IS NULL OR category IS NULL`,
      ).bind(source, JSON.stringify(rows), path, category),
      // An old ad that is renewed later is not a new find. Fresh ones are left
      // for the next `latest`, in case one appeared after this run read it.
      env.DB.prepare(
        `INSERT INTO seen (source, id) SELECT ?1, value ->> 'id' FROM json_each(?2)
         WHERE value ->> 'first_seen' < ?3 ON CONFLICT DO NOTHING`,
      ).bind(source, JSON.stringify(rows.map(({ id, first_seen }) => ({ id, first_seen }))), now - HOUR),
    ];
    if (page.all)
      statements.push(
        env.DB.prepare(
          `UPDATE items SET available = 0 WHERE source = ?1 AND section = ?2 AND available = 1 AND first_seen > ?3
           AND id NOT IN (SELECT value FROM json_each(?4))`,
        ).bind(source, path, page.all.since, JSON.stringify(page.all.ids)),
      );
    await env.DB.batch(statements);
    if (page.more) await save({ ...at, page: at.page + 1 });
  } catch (error) {
    console.error("sweep failed", source, path, at.page, error); // The next round tries this page again.
  }
}
