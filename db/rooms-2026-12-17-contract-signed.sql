-- CONTRACT SIGNED UPGRADE, for a D1 database that already ran the earlier rooms files.
-- A fresh database needs only db/rooms.sql (it already has this).
-- Run once, BEFORE deploying the code that uses it:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-17-contract-signed.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)

-- The day Chris tapped "Mark signed" for this person's contract link (null: not signed).
ALTER TABLE room_people ADD COLUMN contract_signed_at TEXT;
