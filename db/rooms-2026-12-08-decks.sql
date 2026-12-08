-- ROOM DECKS UPGRADE, for a D1 database that already ran the 3 Dec db/rooms.sql.
-- A fresh database needs only db/rooms.sql (it already has all of this).
-- Run once:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-08-decks.sql
-- (ALTER TABLE ... ADD COLUMN fails if run twice; that failure is harmless.)

ALTER TABLE room_templates ADD COLUMN labels_json TEXT NOT NULL DEFAULT '{}';

ALTER TABLE rooms ADD COLUMN labels_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE rooms ADD COLUMN deck_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE rooms ADD COLUMN next_update_number INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS room_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  phase_id INTEGER NOT NULL REFERENCES room_phases(id),
  number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_at TEXT,
  date_label TEXT,
  words TEXT,
  next TEXT,
  loom_item_id INTEGER REFERENCES room_items(id),
  quote_note_id INTEGER REFERENCES room_notes(id),
  set_source TEXT NOT NULL DEFAULT 'items' CHECK (set_source IN ('items','board')),
  settings_json TEXT NOT NULL DEFAULT '{}',
  layout_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  UNIQUE (room_id, number)
);

ALTER TABLE room_items ADD COLUMN update_id INTEGER REFERENCES room_updates(id);
ALTER TABLE room_items ADD COLUMN width INTEGER;
ALTER TABLE room_items ADD COLUMN height INTEGER;

ALTER TABLE room_notes ADD COLUMN update_id INTEGER REFERENCES room_updates(id);
ALTER TABLE room_notes ADD COLUMN is_question INTEGER NOT NULL DEFAULT 0 CHECK (is_question IN (0, 1));
ALTER TABLE room_notes ADD COLUMN answer TEXT CHECK (answer IN ('yes','no'));
ALTER TABLE room_notes ADD COLUMN answered_by_person_id INTEGER REFERENCES room_people(id);
ALTER TABLE room_notes ADD COLUMN answered_at TEXT;

-- Plain phase names, but only if Chris has not already changed the template.
UPDATE room_templates
  SET phases_json = '["Moodboard & discovery","Rough sketches","Choosing a direction","First designs","Refining","Final artwork","Delivery"]'
  WHERE name = 'Brand identity'
    AND phases_json = '["Moodboard & discovery","Rough sketches","Directions","Preliminary","Refinement","Vector","Handoff"]';
