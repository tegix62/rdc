-- STABLE LINKS UPGRADE, for a D1 database that already ran the earlier rooms files.
-- A fresh database needs only db/rooms.sql (it already has this).
-- Run once:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-10-stable-links.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)
-- Then add a long random ROOMS_LINK_SECRET to the Pages project (Production, encrypted).
ALTER TABLE room_people ADD COLUMN link_version INTEGER NOT NULL DEFAULT 1;
