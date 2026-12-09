-- SKETCH NUMBERS UPGRADE, for a D1 database that already ran db/rooms-2026-12-09-one-screen.sql.
-- A fresh database needs only db/rooms.sql (it already has this).
-- Run once:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-09-sketch-numbers.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)

-- Sketches keep counting 1, 2, 3 (next_number). Looms, mood-board pictures and final files now
-- take numbers from 1001, so they no longer leave gaps in the sketches. Items already in a room
-- keep the numbers they have.
ALTER TABLE rooms ADD COLUMN next_other_number INTEGER NOT NULL DEFAULT 1001;
