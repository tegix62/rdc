-- EMAIL-ME-MY-LINK UPGRADE, for a D1 database that already ran the earlier rooms files.
-- A fresh database needs only db/rooms.sql (it already has this).
-- Run once:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-15-link-email.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)
ALTER TABLE room_people ADD COLUMN link_emailed_at TEXT;
