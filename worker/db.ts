import { compileWatch, searchText } from "../shared/match.ts";
import type { Hit, Item, ItemPage, SourceId, SourceStatus, Watch, WatchInput } from "../shared/types.ts";

const KEEP_ITEMS_MS = 60 * 24 * 3600_000;

interface WatchRow extends Omit<Watch, "sources" | "include_wanted" | "active"> {
  sources: string;
  include_wanted: number;
  active: number;
}

type ItemRow = Omit<Item, "available"> & { available: number };

const toItem = (row: ItemRow): Item => ({ ...row, available: row.available === 1 });

const toWatch = (row: WatchRow): Watch => ({
  ...row,
  sources: JSON.parse(row.sources) as SourceId[],
  include_wanted: row.include_wanted === 1,
  active: row.active === 1,
});

export async function listWatches(db: D1Database, activeOnly = false): Promise<Watch[]> {
  const { results } = await db
    .prepare(`SELECT * FROM watches ${activeOnly ? "WHERE active = 1" : ""} ORDER BY id DESC`)
    .all<WatchRow>();
  return results.map(toWatch);
}

const watchValues = (w: WatchInput) => [
  w.name, w.keywords, w.exclude, w.min_price, w.max_price,
  JSON.stringify(w.sources), w.condition, w.include_wanted ? 1 : 0, w.active ? 1 : 0,
];

export async function saveWatch(db: D1Database, input: WatchInput, id?: number): Promise<Watch | null> {
  const row = id === undefined
    ? await db.prepare(
        `INSERT INTO watches (name, keywords, exclude, min_price, max_price, sources, condition, include_wanted, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      ).bind(...watchValues(input), Date.now()).first<WatchRow>()
    : await db.prepare(
        `UPDATE watches SET name = ?, keywords = ?, exclude = ?, min_price = ?, max_price = ?, sources = ?,
         condition = ?, include_wanted = ?, active = ? WHERE id = ? RETURNING *`,
      ).bind(...watchValues(input), id).first<WatchRow>();
  if (!row) return null;

  // Rebuild this watch's hits from what is already stored, marked as pushed:
  // the list fills at once, and only later finds send a notification.
  // A hit that is still waiting to be pushed keeps its place in the queue.
  const watch = toWatch(row);
  const matches = compileWatch(watch);
  const found = (await recentItems(db)).filter((item) => matches(item));
  const keys = JSON.stringify(found.map((item) => [item.source, item.id, item.first_seen]));
  await db.batch([
    db.prepare(
      `DELETE FROM matches WHERE watch_id = ?1 AND (source, item_id) NOT IN
       (SELECT value ->> 0, value ->> 1 FROM json_each(?2))`,
    ).bind(watch.id, keys),
    db.prepare(
      `INSERT INTO matches (watch_id, source, item_id, created_at, pushed)
       SELECT ?1, value ->> 0, value ->> 1, value ->> 2, 1 FROM json_each(?2) WHERE true
       ON CONFLICT DO NOTHING`,
    ).bind(watch.id, keys),
  ]);
  return watch;
}

export async function recentItems(db: D1Database, limit = 400): Promise<Item[]> {
  const { results } = await db
    .prepare("SELECT * FROM items WHERE available = 1 ORDER BY first_seen DESC LIMIT ?").bind(limit).all<ItemRow>();
  return results.map(toItem);
}

export async function listHits(db: D1Database, limit = 100): Promise<Hit[]> {
  const { results } = await db.prepare(
    `SELECT i.*, json_group_array(w.name) AS watches
     FROM matches m JOIN items i ON i.source = m.source AND i.id = m.item_id
     JOIN watches w ON w.id = m.watch_id
     GROUP BY i.source, i.id ORDER BY i.first_seen DESC, i.id DESC LIMIT ?`,
  ).bind(limit).all<ItemRow & { watches: string }>();
  return results.map((row) => ({ ...toItem(row), watches: JSON.parse(row.watches) as string[] }));
}

const PAGE = 50;

/** Everything on sale, newest first. */
export async function browse(
  db: D1Database, filter: { source?: string; category?: string; section?: string; search?: string; after?: string },
): Promise<ItemPage> {
  const where = ["available = 1"];
  const values: (string | number)[] = [];
  const add = (sql: string, ...bound: (string | number)[]) => {
    where.push(sql);
    values.push(...bound);
  };
  if (filter.source) add("source = ?", filter.source);
  if (filter.category) add("category = ?", filter.category);
  if (filter.section) add("section = ?", filter.section);
  for (const word of (filter.search ?? "").split(/\s+/).filter(Boolean).slice(0, 8))
    add("(title || ' ' || description) LIKE ? ESCAPE '\\'", `%${word.replace(/[\\%_]/g, "\\$&")}%`);
  const [, time, id] = /^(\d+):(.+)$/.exec(filter.after ?? "") ?? [];
  if (time && id) add("(first_seen, id) < (?, ?)", Number(time), id);
  const { results } = await db.prepare(
    `SELECT * FROM items WHERE ${where.join(" AND ")} ORDER BY first_seen DESC, id DESC LIMIT ${PAGE + 1}`,
  ).bind(...values).all<ItemRow>();
  const items = results.slice(0, PAGE).map(toItem);
  const last = items.at(-1);
  return { items, next: results.length > PAGE && last ? `${last.first_seen}:${last.id}` : null };
}

/** Which of these are not stored, or are stored without a category or as gone. */
export async function incompleteIds(db: D1Database, source: SourceId, ids: string[]): Promise<Set<string>> {
  const { results } = await db.prepare(
    `SELECT value AS id FROM json_each(?2) WHERE value NOT IN
     (SELECT id FROM items WHERE source = ?1 AND section IS NOT NULL AND available = 1)`,
  ).bind(source, JSON.stringify(ids)).all<{ id: string }>();
  return new Set(results.map((row) => row.id));
}

/** Takes products off the list once the shop no longer has them. */
export async function hideMissing(db: D1Database, source: SourceId, ids: string[]): Promise<void> {
  await db.prepare(
    `UPDATE items SET available = 0 WHERE source = ?1 AND available = 1
     AND id NOT IN (SELECT value FROM json_each(?2))`,
  ).bind(source, JSON.stringify(ids)).run();
}

/** Which of these listings have not been handled before. */
export async function unseenIds(db: D1Database, source: SourceId, ids: string[]): Promise<Set<string>> {
  const { results } = await db.prepare(
    `SELECT value AS id FROM json_each(?2)
     WHERE value NOT IN (SELECT id FROM seen WHERE source = ?1)`,
  ).bind(source, JSON.stringify(ids)).all<{ id: string }>();
  return new Set(results.map((row) => row.id));
}

/**
 * Marks ids as seen and stores their items and matches in one transaction. If
 * anything fails, the ids stay unseen and the next run picks them up again.
 */
export async function storeItems(
  db: D1Database, source: SourceId, seen: string[], items: Item[], watches: Watch[], now: number, silent = false,
): Promise<void> {
  const compiled = watches.map((watch) => ({ id: watch.id, matches: compileWatch(watch) }));
  const matches: [number, string][] = [];
  for (const item of items) {
    const text = searchText(item);
    for (const watch of compiled) if (watch.matches(item, text)) matches.push([watch.id, item.id]);
  }
  const statements = [
    db.prepare(
      `INSERT INTO source_state (source, last_ok, last_run, last_error, failures) VALUES (?1, ?2, ?2, NULL, 0)
       ON CONFLICT (source) DO UPDATE SET last_ok = ?2, last_run = ?2, last_error = NULL, failures = 0`,
    ).bind(source, now),
  ];
  if (seen.length > 0)
    statements.push(
      db.prepare("INSERT INTO seen (source, id) SELECT ?1, value FROM json_each(?2) WHERE true ON CONFLICT DO NOTHING")
        .bind(source, JSON.stringify(seen)),
    );
  if (items.length > 0)
    statements.push(
      db.prepare(
        `INSERT INTO items (source, id, title, description, price, kind, condition, location, url, image, first_seen, category)
         SELECT ?1, value ->> 'id', value ->> 'title', value ->> 'description', value ->> 'price', value ->> 'kind',
                value ->> 'condition', value ->> 'location', value ->> 'url', value ->> 'image', value ->> 'first_seen',
                value ->> 'category'
         FROM json_each(?2) WHERE true ON CONFLICT DO NOTHING`,
      ).bind(source, JSON.stringify(items)),
    );
  if (matches.length > 0)
    statements.push(
      db.prepare(
        `INSERT INTO matches (watch_id, source, item_id, created_at, pushed)
         SELECT value ->> 0, ?1, value ->> 1, ?3, ?4 FROM json_each(?2)
         WHERE value ->> 0 IN (SELECT id FROM watches) ON CONFLICT DO NOTHING`,
      ).bind(source, JSON.stringify(matches), now, silent ? 1 : 0),
    );
  await db.batch(statements);
}

export async function recordFailure(db: D1Database, source: SourceId, error: string, now: number): Promise<number> {
  const row = await db.prepare(
    `INSERT INTO source_state (source, last_run, last_error, failures) VALUES (?1, ?2, ?3, 1)
     ON CONFLICT (source) DO UPDATE SET last_run = ?2, last_error = ?3, failures = failures + 1
     RETURNING failures`,
  ).bind(source, now, error.slice(0, 300)).first<{ failures: number }>();
  return row?.failures ?? 1;
}

export async function sourceStates(db: D1Database): Promise<SourceStatus[]> {
  return (await db.prepare("SELECT * FROM source_state").all<SourceStatus>()).results;
}

/**
 * Drops ads that have most likely been sold, and products long gone from their
 * shop. Their ids stay in `seen`, so they are not announced again.
 */
export async function pruneOld(db: D1Database, now: number): Promise<void> {
  const old = "first_seen < ? AND (source = 'muusikoiden' OR available = 0)";
  const cutoff = now - KEEP_ITEMS_MS;
  await db.batch([
    db.prepare(`DELETE FROM matches WHERE (source, item_id) IN (SELECT source, id FROM items WHERE ${old})`).bind(cutoff),
    db.prepare(`DELETE FROM items WHERE ${old}`).bind(cutoff),
  ]);
}
