-- CADENCE UPGRADE, for a D1 database that already ran the earlier rooms files.
-- A fresh database needs only db/rooms.sql (it already has this).
-- Run once, BEFORE deploying the code that uses it:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-17-cadence.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)

-- "Update every N days" for this room (null: no schedule). The next update is due N days after the last one sent.
ALTER TABLE rooms ADD COLUMN cadence_days INTEGER;
