import type { RequestHandler } from "express";
import type { Env } from "./env.ts";

const COOKIE = "hakuvahti";
const MAX_AGE_S = 365 * 24 * 3600;
const encoder = new TextEncoder();

async function sign(password: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(text));
  return [...new Uint8Array(mac)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Compares MACs of both values, so timing says nothing about the secret. */
async function same(env: Env, a: string, b: string): Promise<boolean> {
  return (await sign(env.PASSWORD, `cmp:${a}`)) === (await sign(env.PASSWORD, `cmp:${b}`));
}

export async function login(env: Env, password: unknown, secure: boolean): Promise<string | null> {
  if (!env.PASSWORD || typeof password !== "string" || !(await same(env, password, env.PASSWORD))) return null;
  const expires = String(Date.now() + MAX_AGE_S * 1000);
  const value = `${expires}.${await sign(env.PASSWORD, `session:${expires}`)}`;
  return `${COOKIE}=${value}; Path=/; Max-Age=${MAX_AGE_S}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
}

export async function isSignedIn(env: Env, cookies: string | undefined): Promise<boolean> {
  const value = cookies?.split(/;\s*/).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [expires, mac] = value?.split(".") ?? [];
  if (!env.PASSWORD || !expires || !mac || !(Number(expires) > Date.now())) return false;
  return same(env, mac, await sign(env.PASSWORD, `session:${expires}`));
}

export const requireLogin = (env: Env): RequestHandler => async (req, res, next) => {
  if (await isSignedIn(env, req.headers.cookie)) next();
  else res.status(401).json({ error: "Sign in first." });
};
