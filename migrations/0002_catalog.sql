ALTER TABLE items ADD COLUMN category TEXT;              -- an id from shared/categories.ts
ALTER TABLE items ADD COLUMN section TEXT;               -- the site's own category, see worker/sources
ALTER TABLE items ADD COLUMN available INTEGER NOT NULL DEFAULT 1; -- 0 when sold out or removed
CREATE INDEX items_available ON items (available, first_seen DESC, id DESC);

-- Learn Muusikoiden.net's feed again, this time keeping every ad and its
-- category. The next check counts as the first, so nothing is announced twice.
DELETE FROM matches WHERE source = 'muusikoiden';
DELETE FROM items WHERE source = 'muusikoiden';
DELETE FROM seen WHERE source = 'muusikoiden';
DELETE FROM source_state WHERE source = 'muusikoiden';
