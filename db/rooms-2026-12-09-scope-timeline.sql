-- SCOPE AND TIMELINE UPGRADE, for a D1 database that already ran db/rooms-2026-12-09-sketch-numbers.sql.
-- A fresh database needs only db/rooms.sql (it already has these columns).
-- Run once:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-09-scope-timeline.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)

-- A room's start date (week 1 starts here) and its payment link.
ALTER TABLE rooms ADD COLUMN project_start TEXT;
ALTER TABLE rooms ADD COLUMN pay_url TEXT;
-- The link to one signer's contract; only that person sees it.
ALTER TABLE room_people ADD COLUMN contract_url TEXT;
-- A stage's planned weeks (whole numbers from the start date) and one line on what happens.
ALTER TABLE room_phases ADD COLUMN plan_from_week INTEGER;
ALTER TABLE room_phases ADD COLUMN plan_to_week INTEGER;
ALTER TABLE room_phases ADD COLUMN plan_note TEXT;
