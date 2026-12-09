-- ONE UPDATE SCREEN UPGRADE (spec 2026-12-09), for a D1 database that already ran the 2026-12-08 migrations.
-- A fresh database needs only db/rooms.sql (it already has all of this).
-- Run once:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-09-one-screen.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)

-- Each update picks its own mood board.
ALTER TABLE room_updates ADD COLUMN board_json TEXT NOT NULL DEFAULT '[]';

-- "Pitch" is retired: a room before signing is just a room whose first update is early.
UPDATE room_phases SET status = 'current', started_at = COALESCE(started_at, CURRENT_TIMESTAMP)
WHERE id IN (
  SELECT MIN(p.id) FROM room_phases p JOIN rooms r ON r.id = p.room_id
  WHERE r.status = 'pitch' AND p.position = (SELECT MIN(position) FROM room_phases WHERE room_id = r.id)
  GROUP BY p.room_id
) AND NOT EXISTS (SELECT 1 FROM room_phases c WHERE c.room_id = room_phases.room_id AND c.status = 'current');
UPDATE rooms SET status = 'active' WHERE status = 'pitch';
