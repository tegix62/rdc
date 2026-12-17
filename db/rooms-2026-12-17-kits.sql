-- KITS, for a D1 database that already ran the earlier rooms files.
-- A fresh database needs only db/rooms.sql (it already has this).
-- Run once, BEFORE deploying the code that shows the kits (safe to run twice):
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-17-kits.sql

-- Two starting points for a new room. A kit is a template: its stages and the blocks a new room starts with.
-- (The Project kit is the existing Brand identity template.)
INSERT OR IGNORE INTO room_templates (name, phases_json, order_json) VALUES
  ('Pitch', '["Pitch","Decision"]', '[{"id":"b1","type":"cover"},{"id":"b2","type":"words"},{"id":"b3","type":"board"},{"id":"b4","type":"next"}]'),
  ('Weekly', '["Weekly"]', '[{"id":"b1","type":"cover"},{"id":"b2","type":"progress"},{"id":"b3","type":"questions"},{"id":"b4","type":"next"},{"id":"b5","type":"files"}]');
