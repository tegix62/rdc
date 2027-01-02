-- Client rooms (/for/<company>), in the same D1 database as enquiries.
--
-- WHY D1 AND NOT SANITY: same reason as db/schema.sql. The Sanity dataset is
-- public-read; a client's unreleased sketches, notes and contacts must have
-- no public read path. D1 is reachable only through a Function with the
-- database bound, or the Cloudflare dashboard behind Chris's login.
-- Files live in the private R2 bucket ROOMS_BUCKET, never here.
--
-- Apply with:
--   npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms.sql
-- Safe to re-run: every statement is IF NOT EXISTS / OR IGNORE.
--
-- Design: docs/superpowers/specs/2026-12-03-client-rooms-design.md

CREATE TABLE IF NOT EXISTS room_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  phases_json TEXT NOT NULL,
  -- Label overrides for rooms made from this template (key -> text); see
  -- src/lib/rooms/deckData.ts for the keys and their plain defaults.
  labels_json TEXT NOT NULL DEFAULT '{}',
  -- Blocks (2026-12-08): the running order new rooms start with, named setups for a
  -- new update, and wording Chris saved as suggestions. Validated by deck/blocks.ts.
  order_json TEXT NOT NULL DEFAULT '',
  setups_json TEXT NOT NULL DEFAULT '[]',
  suggestions_json TEXT NOT NULL DEFAULT '{}'
);
INSERT OR IGNORE INTO room_templates (name, phases_json) VALUES
  ('Brand identity', '["Moodboard & discovery","Rough sketches","Choosing a direction","First designs","Refining","Final artwork","Delivery"]'),
  -- Placeholder until Chris names the video phases.
  ('Video', '["Moodboard & discovery","Handoff"]');
-- Kits (2026-12-17): the starting blocks and stages of a pitch room and a weekly room.
INSERT OR IGNORE INTO room_templates (name, phases_json, order_json) VALUES
  ('Pitch', '["Pitch","Decision"]', '[{"id":"b1","type":"cover"},{"id":"b2","type":"words"},{"id":"b3","type":"board"},{"id":"b4","type":"next"}]'),
  ('Weekly', '["Weekly"]', '[{"id":"b1","type":"cover"},{"id":"b2","type":"progress"},{"id":"b3","type":"questions"},{"id":"b4","type":"next"},{"id":"b5","type":"files"}]');


CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  company TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pitch','active','closed','off')),
  template_id INTEGER,
  intro TEXT,
  arena_channel TEXT,
  arena_public INTEGER NOT NULL DEFAULT 0,
  arena_refreshed_at TEXT,
  arena_next_number INTEGER NOT NULL DEFAULT 1,
  review_url TEXT,
  ask_visible INTEGER NOT NULL DEFAULT 0,
  scope_deliverables TEXT,
  scope_revisions TEXT,
  scope_process_line TEXT,
  pitch_refs_json TEXT NOT NULL DEFAULT '[]',
  -- 1: a deck (the Presentation tab). No client: no link, nobody on it, nothing sent.
  deck INTEGER NOT NULL DEFAULT 0,
  -- Item numbers only ever go up: a deleted item's number stays retired.
  -- Sketches count 1, 2, 3 on their own (next_number); Looms, mood-board pictures and
  -- final files take numbers from 1001 (next_other_number), so a sketch's number never skips.
  next_number INTEGER NOT NULL DEFAULT 1,
  next_other_number INTEGER NOT NULL DEFAULT 1001,
  -- Week 1 of the timeline starts on this date (YYYY-MM-DD), and the room's payment link.
  project_start TEXT,
  pay_url TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  closed_at TEXT,
  -- Room decks: label overrides (key -> text) and room-wide deck settings
  -- (lattice, type, inside, media). Both validated by deckData.ts on write.
  labels_json TEXT NOT NULL DEFAULT '{}',
  deck_json TEXT NOT NULL DEFAULT '{}',
  -- Update numbers, like item numbers, only ever go up.
  next_update_number INTEGER NOT NULL DEFAULT 1,
  -- Blocks: the room's running order (a list of blocks); empty = the default order.
  order_json TEXT NOT NULL DEFAULT '',
  -- Cadence: update every N days (null: no schedule); the next update is due N days after the last one sent.
  cadence_days INTEGER
);

CREATE TABLE IF NOT EXISTS room_people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  name TEXT NOT NULL,
  email TEXT,
  -- SHA-256 of the personal-link token. The token itself is never stored.
  token_hash TEXT NOT NULL UNIQUE,
  revoked INTEGER NOT NULL DEFAULT 0,
  -- Raised to make a new permanent link (the old one stops). Used with ROOMS_LINK_SECRET.
  link_version INTEGER NOT NULL DEFAULT 1,
  -- This person's own contract link; only they see it.
  contract_url TEXT,
  -- When "email me my link" last sent this person their link (at most one every ten minutes).
  link_emailed_at TEXT,
  -- When Chris marked this person's contract signed (null: not signed).
  contract_signed_at TEXT,
  first_opened_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_phases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('upcoming','current','done')),
  started_at TEXT,
  ended_at TEXT,
  -- Planned weeks from the room's project_start, and one line on what happens.
  plan_from_week INTEGER,
  plan_to_week INTEGER,
  plan_note TEXT
);

CREATE TABLE IF NOT EXISTS room_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  phase_id INTEGER REFERENCES room_phases(id),
  kind TEXT NOT NULL CHECK (kind IN ('sketch','image','loom','file','portfolio','text')),
  number INTEGER NOT NULL,
  original_key TEXT,
  client_key TEXT,
  url TEXT,
  caption TEXT,
  deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  -- Room decks: the update that shows this item, and the client version's
  -- pixel size (the layout needs real proportions; sketches are never cropped).
  update_id INTEGER REFERENCES room_updates(id),
  width INTEGER,
  height INTEGER,
  -- Upload safety: a key per uploaded file (a repeat finds the same item), and 0 while the
  -- original has not arrived (the small copy goes up first).
  upload_key TEXT,
  original_saved INTEGER NOT NULL DEFAULT 1,
  UNIQUE (room_id, number)
);
CREATE UNIQUE INDEX IF NOT EXISTS room_items_upload_key ON room_items (room_id, upload_key) WHERE upload_key IS NOT NULL;
-- Numbers set aside for an upload batch that has not arrived yet.
CREATE TABLE IF NOT EXISTS room_number_holds (
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  number INTEGER NOT NULL,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (room_id, number)
);

-- ROOM DECKS: one update per check-in. Drafts are Chris's alone; a client sees
-- an update once it is published. layout_json keeps the seeds and locks Chris
-- settled on, so the client sees exactly what he published.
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
  -- Blocks: this update's running order, copied from the room at creation and kept
  -- at publish; empty = dealt as before blocks existed.
  blocks_json TEXT NOT NULL DEFAULT '',
  -- This update's mood board: ordered picks [{"a":<Are.na number>} | {"i":<item number>}, "big":true on up to 3].
  board_json TEXT NOT NULL DEFAULT '[]',
  UNIQUE (room_id, number)
);

CREATE TABLE IF NOT EXISTS room_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  phase_id INTEGER REFERENCES room_phases(id),
  kind TEXT NOT NULL CHECK (kind IN ('note','decision','change_request')),
  source TEXT NOT NULL CHECK (source IN ('page','text','email','call')),
  -- NULL means Chris wrote it.
  author_person_id INTEGER REFERENCES room_people(id),
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','addressed','confirmed')),
  scope_note TEXT,
  supersedes_id INTEGER REFERENCES room_notes(id),
  confirmed_by_person_id INTEGER REFERENCES room_people(id),
  confirmed_at TEXT,
  created_at TEXT NOT NULL,
  -- Room decks: the update that shows this note; a decision Chris asks as a
  -- question is answered Yes / No by a client, who can change it until Chris
  -- marks it addressed or confirmed.
  update_id INTEGER REFERENCES room_updates(id),
  is_question INTEGER NOT NULL DEFAULT 0 CHECK (is_question IN (0, 1)),
  answer TEXT CHECK (answer IN ('yes','no')),
  answered_by_person_id INTEGER REFERENCES room_people(id),
  answered_at TEXT
);

CREATE TABLE IF NOT EXISTS room_note_items (
  note_id INTEGER NOT NULL REFERENCES room_notes(id),
  item_number INTEGER NOT NULL,
  PRIMARY KEY (note_id, item_number)
);

CREATE TABLE IF NOT EXISTS room_picks (
  person_id INTEGER NOT NULL REFERENCES room_people(id),
  item_id INTEGER NOT NULL REFERENCES room_items(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (person_id, item_id)
);

CREATE TABLE IF NOT EXISTS room_phase_views (
  person_id INTEGER NOT NULL REFERENCES room_people(id),
  phase_id INTEGER NOT NULL REFERENCES room_phases(id),
  first_opened_at TEXT NOT NULL,
  PRIMARY KEY (person_id, phase_id)
);

-- The Are.na board, kept as the last good copy (the rainy-day fallback).
CREATE TABLE IF NOT EXISTS room_arena_blocks (
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  block_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  title TEXT,
  image_key TEXT,
  source_url TEXT,
  anchor INTEGER NOT NULL DEFAULT 0,
  retired INTEGER NOT NULL DEFAULT 0,
  first_seen_at TEXT NOT NULL,
  PRIMARY KEY (room_id, block_id),
  UNIQUE (room_id, number)
);

CREATE TABLE IF NOT EXISTS room_referrals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  person_id INTEGER REFERENCES room_people(id),
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  person_id INTEGER REFERENCES room_people(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
INSERT OR IGNORE INTO room_settings (key, value) VALUES
  ('disclaimer', 'Work in progress. Property of Rumeau Design Co. For internal process review only; not a final deliverable.');
