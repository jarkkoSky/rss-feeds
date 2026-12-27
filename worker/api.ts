import express, { type ErrorRequestHandler, type Express } from "express";
import { CATEGORIES } from "../shared/categories.ts";
import { compileWatch } from "../shared/match.ts";
import { findSection } from "../shared/sections.ts";
import { SOURCES, type Status, type WatchInput } from "../shared/types.ts";
import { login, requireLogin } from "./auth.ts";
import { browse, listHits, listWatches, recentItems, saveWatch, sourceStates } from "./db.ts";
import type { Env } from "./env.ts";
import { sendToAll } from "./push.ts";
import { saveOrigin, vapidKeys } from "./settings.ts";

class BadRequest extends Error {}

function text(value: unknown, field: string, max: number): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.length > max) throw new BadRequest(`${field} is not valid.`);
  return value.trim();
}

function euros(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0)
    throw new BadRequest(`${field} must be a whole number of euros.`);
  return value;
}

export function parseWatch(body: Record<string, unknown> = {}): WatchInput {
  const section = findSection(text(body.section, "Subcategory", 80));
  const watch: WatchInput = {
    name: text(body.name, "Name", 80),
    keywords: text(body.keywords, "Search words", 500),
    exclude: text(body.exclude, "Excluded words", 500),
    min_price: euros(body.min_price, "Lowest price"),
    max_price: euros(body.max_price, "Highest price"),
    sources: SOURCES.map((s) => s.id).filter((id) => Array.isArray(body.sources) && body.sources.includes(id)),
    category: section?.category ?? CATEGORIES.find(({ id }) => id === body.category)?.id ?? "",
    section: section?.path ?? "",
    condition: body.condition === "new" || body.condition === "used" ? body.condition : "any",
    include_wanted: body.include_wanted === true,
    active: body.active !== false,
  };
  if (watch.min_price !== null && watch.max_price !== null && watch.min_price > watch.max_price)
    throw new BadRequest("The lowest price is above the highest price.");
  if (!watch.keywords && !watch.category && watch.max_price === null && watch.min_price === null)
    throw new BadRequest("Give at least a search word, a category or a price.");
  watch.name ||= watch.keywords || section?.name || CATEGORIES.find(({ id }) => id === watch.category)?.name || "Untitled watch";
  watch.name = watch.name.slice(0, 80);
  return watch;
}

const isLocal = (host = "") => /^(localhost|127\.0\.0\.1)(:|$)/.test(host);

export function createApi(env: Env): Express {
  const app = express();
  app.disable("x-powered-by");
  app.disable("etag");
  app.use(express.json({ limit: "20kb" }));
  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  app.post("/api/login", async (req, res) => {
    const ip = String(req.headers["cf-connecting-ip"] ?? "local");
    if (env.LOGIN_LIMIT && !(await env.LOGIN_LIMIT.limit({ key: ip })).success)
      return void res.status(429).json({ error: "Too many tries. Wait a minute." });
    const cookie = await login(env, req.body?.password, !isLocal(req.headers.host));
    if (!cookie) return void res.status(401).json({ error: "That password is not right." });
    res.set("Set-Cookie", cookie).json({ ok: true });
  });

  app.use("/api", requireLogin(env));

  app.get("/api/hits", async (_req, res) => void res.json(await listHits(env.DB)));

  app.get("/api/items", async (req, res) => {
    const param = (name: string) => (typeof req.query[name] === "string" ? req.query[name].slice(0, 200) : undefined);
    res.json(await browse(env.DB, {
      source: param("source"), category: param("category"), section: param("section"), search: param("search"), after: param("after"),
    }));
  });

  app.get("/api/watches", async (_req, res) => void res.json(await listWatches(env.DB)));

  app.post("/api/watches", async (req, res) => {
    res.status(201).json(await saveWatch(env.DB, parseWatch(req.body)));
  });

  // What a watch would have found among the listings already stored.
  app.post("/api/watches/preview", async (req, res) => {
    const watch = parseWatch(req.body);
    const matches = compileWatch(watch);
    const items = await recentItems(env.DB, watch);
    const found = items.filter((item) => matches(item));
    res.json({ checked: items.length, found: found.length, examples: found.slice(0, 3) });
  });

  app.put("/api/watches/:id", async (req, res) => {
    const watch = await saveWatch(env.DB, parseWatch(req.body), Number(req.params.id));
    if (watch) res.json(watch);
    else res.status(404).json({ error: "That watch no longer exists." });
  });

  app.delete("/api/watches/:id", async (req, res) => {
    await env.DB.prepare("DELETE FROM watches WHERE id = ?").bind(Number(req.params.id)).run();
    res.status(204).end();
  });

  app.get("/api/status", async (_req, res) => {
    const devices = await env.DB.prepare("SELECT count(*) AS n FROM subscriptions").first<{ n: number }>();
    const status: Status = {
      sources: await sourceStates(env.DB),
      devices: devices?.n ?? 0,
      vapidPublicKey: (await vapidKeys(env.DB)).publicKey,
    };
    res.json(status);
  });

  app.post("/api/subscriptions", async (req, res) => {
    const { endpoint, keys } = req.body ?? {};
    if (typeof endpoint !== "string" || !endpoint.startsWith("https://") ||
        typeof keys?.p256dh !== "string" || typeof keys?.auth !== "string")
      throw new BadRequest("That is not a push subscription.");
    await env.DB.prepare("INSERT OR REPLACE INTO subscriptions (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?)")
      .bind(endpoint, keys.p256dh, keys.auth, Date.now()).run();
    await saveOrigin(env.DB, `${isLocal(req.headers.host) ? "http" : "https"}://${req.headers.host}`);
    res.status(201).json({ ok: true });
  });

  app.post("/api/subscriptions/remove", async (req, res) => {
    await env.DB.prepare("DELETE FROM subscriptions WHERE endpoint = ?").bind(String(req.body?.endpoint)).run();
    res.status(204).end();
  });

  app.post("/api/test-push", async (_req, res) => {
    const accepted = await sendToAll(env, {
      title: "Hakuvahti works",
      body: "New finds will arrive like this.",
      path: "/",
      tag: "test",
    });
    if (accepted) res.json({ accepted });
    else res.status(502).json({
      error: accepted === null ? "No device has notifications on yet." : "The push service refused the message.",
    });
  });

  app.use("/api", (_req, res) => void res.status(404).json({ error: "Not found." }));

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof BadRequest) return void res.status(400).json({ error: error.message });
    if (error?.type?.startsWith?.("entity.")) return void res.status(400).json({ error: "The request was not valid." });
    console.error(error);
    res.status(500).json({ error: "Something went wrong on the server." });
  };
  app.use(onError);
  return app;
}
