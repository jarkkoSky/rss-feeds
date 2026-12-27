CREATE TABLE items (
  source TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price INTEGER,              -- whole euros, NULL when the listing gives none
  kind TEXT NOT NULL,         -- 'sell' | 'buy' | 'other'
  condition TEXT NOT NULL,    -- 'new' | 'used' | 'unknown'
  location TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  image TEXT,
  first_seen INTEGER NOT NULL, -- unix ms
  PRIMARY KEY (source, id)
) WITHOUT ROWID;
CREATE INDEX items_first_seen ON items (first_seen DESC);

-- Every listing id a site has shown, so that nothing is announced twice.
CREATE TABLE seen (
  source TEXT NOT NULL,
  id TEXT NOT NULL,
  PRIMARY KEY (source, id)
) WITHOUT ROWID;

CREATE TABLE watches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '',
  exclude TEXT NOT NULL DEFAULT '',
  min_price INTEGER,
  max_price INTEGER,
  sources TEXT NOT NULL DEFAULT '[]', -- JSON array, empty means all
  condition TEXT NOT NULL DEFAULT 'any',
  include_wanted INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE matches (
  watch_id INTEGER NOT NULL REFERENCES watches (id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  item_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  pushed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (watch_id, source, item_id)
) WITHOUT ROWID;
CREATE INDEX matches_item ON matches (source, item_id);
CREATE INDEX matches_unpushed ON matches (created_at) WHERE pushed = 0;

CREATE TABLE subscriptions (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
) WITHOUT ROWID;

-- What the app works out by itself: its push keys and its public address.
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE source_state (
  source TEXT PRIMARY KEY,
  last_ok INTEGER,
  last_run INTEGER,
  last_error TEXT,
  failures INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
