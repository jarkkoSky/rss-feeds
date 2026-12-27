import { buildPushPayload } from "@block65/webcrypto-web-push";
import { SOURCES, type Item } from "../shared/types.ts";
import type { Env } from "./env.ts";
import { appOrigin, vapidKeys } from "./settings.ts";

export interface Notice {
  title: string;
  body: string;
  /** Path inside the app that a tap opens. */
  path: string;
  tag: string;
}

interface Device {
  endpoint: string;
  p256dh: string;
  auth: string;
}

const RETRY_MS = 24 * 3600_000;

/** Sends to every device. Returns how many accepted it, or null with no devices. */
export async function sendToAll(env: Env, notice: Notice): Promise<number | null> {
  const { results: devices } = await env.DB.prepare("SELECT * FROM subscriptions").all<Device>();
  if (devices.length === 0) return null;
  const origin = await appOrigin(env.DB);
  if (!origin) return null; // Saved together with the first device.
  const keys = await vapidKeys(env.DB);
  // This shape is "declarative web push": current iOS shows it by itself, and
  // the service worker reads the same fields everywhere else.
  const data = {
    web_push: 8030,
    notification: {
      title: notice.title,
      body: notice.body,
      navigate: origin + notice.path,
      tag: notice.tag,
    },
  };
  const outcomes = await Promise.all(
    devices.map(async (device) => {
      try {
        const payload = await buildPushPayload(
          { data, options: { ttl: 24 * 3600, urgency: "high" } },
          { endpoint: device.endpoint, expirationTime: null, keys: { p256dh: device.p256dh, auth: device.auth } },
          { subject: origin, ...keys },
        );
        const res = await fetch(device.endpoint, payload as RequestInit);
        if (res.ok) return true;
        console.error("push refused", new URL(device.endpoint).host, res.status, await res.text());
        // The push service says this device has unsubscribed.
        if (res.status === 404 || res.status === 410)
          await env.DB.prepare("DELETE FROM subscriptions WHERE endpoint = ?").bind(device.endpoint).run();
      } catch (error) {
        console.error("push failed", error);
      }
      return false;
    }),
  );
  return outcomes.filter(Boolean).length;
}

export const formatPrice = (price: number | null) =>
  price === null ? "" : `${price.toLocaleString("fi-FI")} €`;

/** Pushes every waiting match as one notification, and retries for a day. */
export async function pushWaiting(env: Env, now: number): Promise<void> {
  const { results } = await env.DB.prepare(
    `SELECT i.*, json_group_array(w.name) AS watches FROM matches m
     JOIN items i ON i.source = m.source AND i.id = m.item_id JOIN watches w ON w.id = m.watch_id
     WHERE m.pushed = 0 AND m.created_at > ?
     GROUP BY i.source, i.id ORDER BY i.first_seen DESC LIMIT 100`,
  ).bind(now - RETRY_MS).all<Item & { watches: string }>();
  if (results.length === 0) return;

  const accepted = await sendToAll(env, describe(results));
  if (accepted === 0) return; // Every device failed: leave them for the next run.
  await env.DB.prepare(
    `UPDATE matches SET pushed = 1 WHERE pushed = 0 AND (source, item_id) IN
     (SELECT value ->> 0, value ->> 1 FROM json_each(?))`,
  ).bind(JSON.stringify(results.map((item) => [item.source, item.id]))).run();
}

export function describe(items: (Item & { watches: string })[]): Notice {
  const first = items[0]!;
  const line = (item: Item) => [item.title, formatPrice(item.price)].filter(Boolean).join(" · ");
  const key = `${first.source}:${first.id}`;
  if (items.length === 1) {
    const site = SOURCES.find((source) => source.id === first.source)?.name ?? first.source;
    const names = (JSON.parse(first.watches) as string[]).join(", ");
    return {
      title: line(first),
      body: [names, site, first.location].filter(Boolean).join(" · "),
      path: `/?hit=${encodeURIComponent(key)}`,
      tag: key,
    };
  }
  const shown = items.slice(0, 4).map(line);
  if (items.length > shown.length) shown.push(`and ${items.length - shown.length} more`);
  return { title: `${items.length} new finds`, body: shown.join("\n"), path: "/", tag: key };
}
