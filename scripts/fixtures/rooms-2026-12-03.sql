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
  phases_json TEXT NOT NULL
);
INSERT OR IGNORE INTO room_templates (name, phases_json) VALUES
  ('Brand identity', '["Moodboard & discovery","Rough sketches","Directions","Preliminary","Refinement","Vector","Handoff"]'),
  -- Placeholder until Chris names the video phases.
  ('Video', '["Moodboard & discovery","Handoff"]');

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
  -- Item numbers only ever go up: a deleted item's number stays retired.
  next_number INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS room_people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  name TEXT NOT NULL,
  email TEXT,
  -- SHA-256 of the personal-link token. The token itself is never stored.
  token_hash TEXT NOT NULL UNIQUE,
  revoked INTEGER NOT NULL DEFAULT 0,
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
  ended_at TEXT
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
  created_at TEXT NOT NULL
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
  ('disclaimer', 'Internal deliverable. Property of Rumeau Design Co. For internal process review only; not a final deliverable.');
