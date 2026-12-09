-- ROOM DECKS BLOCKS UPGRADE, for a D1 database that already ran db/rooms-2026-12-08-decks.sql.
-- A fresh database needs only db/rooms.sql (it already has all of this).
-- Run once:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-08-blocks.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)
-- Updates that already exist keep an empty blocks_json: they are dealt exactly as before.

ALTER TABLE room_templates ADD COLUMN order_json TEXT NOT NULL DEFAULT '';
ALTER TABLE room_templates ADD COLUMN setups_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE room_templates ADD COLUMN suggestions_json TEXT NOT NULL DEFAULT '{}';

ALTER TABLE rooms ADD COLUMN order_json TEXT NOT NULL DEFAULT '';

ALTER TABLE room_updates ADD COLUMN blocks_json TEXT NOT NULL DEFAULT '';
