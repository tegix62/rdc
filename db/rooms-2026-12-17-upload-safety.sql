-- UPLOAD SAFETY UPGRADE, for a D1 database that already ran the earlier rooms files.
-- A fresh database needs only db/rooms.sql (it already has this).
-- Run once, BEFORE deploying the code that uses it:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-17-upload-safety.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)

-- A key the Studio makes for each file it uploads: sending the same file again (after a lost
-- response) finds the item that is already there instead of making a second one.
ALTER TABLE room_items ADD COLUMN upload_key TEXT;
-- 0 while a sketch's small copy is in the room but its full original has not arrived yet.
ALTER TABLE room_items ADD COLUMN original_saved INTEGER NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX IF NOT EXISTS room_items_upload_key ON room_items (room_id, upload_key) WHERE upload_key IS NOT NULL;
-- Numbers set aside for an upload batch that has not arrived yet (the counters never go back,
-- so a hold that is never used is a gap, like a deleted sketch).
CREATE TABLE IF NOT EXISTS room_number_holds (
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  number INTEGER NOT NULL,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (room_id, number)
);
