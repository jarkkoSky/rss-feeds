-- Muusikoiden.net's ads are now filed by subcategory. Forget the main category
-- they were filed under, so that the next round files them again.
UPDATE items SET section = NULL WHERE source = 'muusikoiden';
DELETE FROM settings WHERE key = 'sweep:muusikoiden';
CREATE INDEX items_section ON items (section, first_seen DESC, id DESC);
