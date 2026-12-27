export interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

const base64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** The keys that identify this app to push services, made on first use. */
export async function vapidKeys(db: D1Database): Promise<VapidKeys> {
  const saved = await read(db, "vapid");
  if (saved) return JSON.parse(saved) as VapidKeys;
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"],
  )) as CryptoKeyPair;
  const keys: VapidKeys = {
    publicKey: base64url((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer),
    privateKey: ((await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey).d!,
  };
  // Devices subscribe with these keys, so the first pair written must win.
  await db.prepare("INSERT INTO settings VALUES ('vapid', ?) ON CONFLICT DO NOTHING").bind(JSON.stringify(keys)).run();
  return JSON.parse((await read(db, "vapid"))!) as VapidKeys;
}

/** The address the app was last used from; scheduled runs have no request to tell them. */
export const appOrigin = (db: D1Database) => read(db, "origin");

export async function saveOrigin(db: D1Database, origin: string): Promise<void> {
  await db.prepare("INSERT OR REPLACE INTO settings VALUES ('origin', ?)").bind(origin).run();
}

const read = (db: D1Database, key: string) =>
  db.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<string>("value");
