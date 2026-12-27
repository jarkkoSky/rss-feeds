import { SOURCES, type Item, type SourceId } from "../shared/types.ts";
import { listWatches, pruneOld, recordFailure, storeItems, unseenIds } from "./db.ts";
import type { Env } from "./env.ts";
import { pushWaiting, sendToAll } from "./push.ts";
import { READERS } from "./sources/index.ts";

/** Failed runs in a row before the phone is told; six runs are an hour. */
const ALERT_AFTER = 6;

/** Each listing is one more page to load and read, and a free-plan run gets 10 ms of CPU time. */
const MAX_LISTINGS = 3;

/** Reads one site, stores what is new and notifies about matches. */
export async function checkSource(env: Env, source: SourceId, now = Date.now()): Promise<void> {
  try {
    const ids = await READERS[source].latestIds();
    // An empty list means the site changed, not that nothing is for sale.
    if (ids.length === 0) throw new Error("No listings found. The site may have changed.");
    const firstRun = !(await env.DB.prepare("SELECT 1 FROM source_state WHERE source = ? AND last_ok IS NOT NULL")
      .bind(source).first());
    const unseen = await unseenIds(env.DB, source, ids);
    const fresh = [...new Set(ids)].filter((id) => unseen.has(id));
    // The first run only learns what is already there, and shows a few of the
    // latest. After that, whatever exceeds one run's share waits for the next.
    const batch = firstRun ? fresh.slice(-MAX_LISTINGS) : fresh.slice(0, MAX_LISTINGS);

    const done = firstRun ? fresh.filter((id) => !batch.includes(id)) : [];
    const items: Item[] = [];
    let problem: unknown;
    for (const id of batch) {
      try {
        const listing = await READERS[source].listing(id);
        // One millisecond apart, so that finds sort in the site's own order.
        if (listing) items.push({ ...listing, source, first_seen: now + items.length });
        done.push(id);
      } catch (error) {
        problem = error; // This one stays unseen and is tried again.
      }
    }
    const watches = items.length > 0 ? await listWatches(env.DB, true) : [];
    await storeItems(env.DB, source, done, items, watches, now, firstRun);
    if (problem) throw problem;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("check failed", source, message);
    const failures = await recordFailure(env.DB, source, message, now);
    if (failures === ALERT_AFTER)
      await sendToAll(env, {
        title: `${SOURCES.find((s) => s.id === source)?.name} checks are failing`,
        body: "You will not get new finds from it until this is fixed.",
        path: "/?view=settings",
        tag: `failing:${source}`,
      });
  }
  await pushWaiting(env, now);
  if (new Date(now).getUTCHours() === 3 && new Date(now).getUTCMinutes() < 10) await pruneOld(env.DB, now);
}
