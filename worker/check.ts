import { SOURCES, type Item, type SourceId } from "../shared/types.ts";
import { hideMissing, listWatches, pruneOld, recordFailure, storeItems, unseenIds } from "./db.ts";
import type { Env } from "./env.ts";
import { pushWaiting, sendToAll } from "./push.ts";
import { type Entry, READERS } from "./sources/index.ts";
import { sweep } from "./sweep.ts";

/** Failed runs in a row before the phone is told; six runs are an hour. */
const ALERT_AFTER = 6;

/** A site that keeps refusing is then asked only this often. */
const BACK_OFF_MS = 6 * 3600_000;

/** Reads one site, stores what is new and notifies about matches. */
export async function checkSource(env: Env, source: SourceId, now = Date.now()): Promise<void> {
  const state = await env.DB.prepare("SELECT last_ok, last_run, failures FROM source_state WHERE source = ?")
    .bind(source).first<{ last_ok: number | null; last_run: number; failures: number }>();
  const waiting = state && state.failures >= ALERT_AFTER && now - state.last_run < BACK_OFF_MS;
  const known = waiting ? null : await readSource(env, source, now, !state?.last_ok);
  await pushWaiting(env, now);
  // Last, because it is the heaviest part: if the run is cut off for using too
  // much CPU time, the alerts have already gone out.
  if (known) await sweep(env, source, READERS[source].catalog, known, now);
  if (new Date(now).getUTCHours() === 3 && new Date(now).getUTCMinutes() < 10) await pruneOld(env.DB, now);
}

/** Returns what the site lists now, or null when the run should not do more reading. */
async function readSource(
  env: Env, source: SourceId, now: number, firstRun: boolean,
): Promise<Map<string, Entry> | null> {
  try {
    const { latest, perRun, complete } = READERS[source];
    const entries = new Map((await latest()).map((entry) => [entry.id, entry]));
    // An empty list means the site changed, not that nothing is for sale.
    if (entries.size === 0) throw new Error("No listings found. The site may have changed.");
    const unseen = await unseenIds(env.DB, source, [...entries.keys()]);
    const fresh = [...entries.values()].filter((entry) => unseen.has(entry.id));
    // The first run only learns what is already there, and shows a few of the
    // latest. After that, whatever exceeds one run's share waits for the next.
    const batch = firstRun ? fresh.slice(-perRun) : fresh.slice(0, perRun);

    const done = firstRun ? fresh.slice(0, -perRun).map((entry) => entry.id) : [];
    const items: Item[] = [];
    let problem: unknown;
    for (const entry of batch) {
      try {
        const listing = await entry.load();
        if (listing) items.push({ ...listing, source, first_seen: entry.changed ?? now, available: true });
        done.push(entry.id);
      } catch (error) {
        problem = error; // This one stays unseen and is tried again.
      }
    }
    const watches = items.length > 0 ? await listWatches(env.DB, true) : [];
    await storeItems(env.DB, source, done, items, watches, now, firstRun);
    if (complete) await hideMissing(env.DB, source, [...entries.keys()]);
    if (problem) throw problem;
    // A shop's new products are pages of their own, which is enough for one run.
    return complete && batch.length > 0 ? null : entries;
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
    return null;
  }
}
