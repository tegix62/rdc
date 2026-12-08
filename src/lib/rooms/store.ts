/*
  CLIENT ROOMS: EVERY READ AND WRITE OF THE D1 TABLES IN db/rooms.sql.

  Takes the database as its first argument (a D1 binding in production,
  scripts/lib/fake-d1.mjs in tests), so nothing here knows about requests,
  cookies or Cloudflare. Rules the spec fixes are enforced here, once:
  numbers never move, one current phase, confirmed notes are locked.

  Spec: docs/superpowers/specs/2026-12-03-client-rooms-design.md
*/
import {hashToken, newToken} from './tokens.ts';

export type RoomStatus = 'pitch' | 'active' | 'closed' | 'off';
export type ItemKind = 'sketch' | 'image' | 'loom' | 'file' | 'portfolio' | 'text';
export type NoteKind = 'note' | 'decision' | 'change_request';
export type NoteSource = 'page' | 'text' | 'email' | 'call';

export interface D1Stmt {
  bind(...v: unknown[]): D1Stmt;
  first<T = any>(col?: string): Promise<T | null>;
  all<T = any>(): Promise<{results: T[]}>;
  run(): Promise<{meta?: {changes?: number; last_row_id?: number}}>;
}
export interface D1Like {
  prepare(sql: string): D1Stmt;
  batch(stmts: D1Stmt[]): Promise<{results?: any[]}[]>;
}

export type Room = Record<string, any> & {id: number; slug: string; company: string; status: RoomStatus};
export type Person = Record<string, any> & {id: number; room_id: number; name: string; revoked: number};
export type Phase = Record<string, any> & {id: number; room_id: number; name: string; position: number; status: string};
export type Item = Record<string, any> & {id: number; room_id: number; number: number; kind: ItemKind};
export type Note = Record<string, any> & {id: number; kind: NoteKind; status: string; itemNumbers: number[]; supersededBy: number | null};

const ITEM_KINDS: ItemKind[] = ['sketch', 'image', 'loom', 'file', 'portfolio', 'text'];
const NOTE_KINDS: NoteKind[] = ['note', 'decision', 'change_request'];
const NOTE_SOURCES: NoteSource[] = ['page', 'text', 'email', 'call'];
const STATUSES: RoomStatus[] = ['pitch', 'active', 'closed', 'off'];

const fail = (msg: string): never => {
  throw new Error(msg);
};

export function isValidSlug(s: string): boolean {
  return typeof s === 'string' && s.length >= 2 && s.length <= 60 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);
}

// ---- Rooms -----------------------------------------------------------------

export async function createRoom(
  db: D1Like,
  input: {slug: string; company: string; templateName: string; status?: 'pitch' | 'active'},
  now: string,
): Promise<Room> {
  if (!isValidSlug(input.slug)) fail(`invalid slug: ${input.slug}`);
  if (!input.company?.trim()) fail('company is required');
  const status = input.status ?? 'pitch';
  const tpl = await db.prepare('SELECT id, phases_json FROM room_templates WHERE name = ?').bind(input.templateName).first();
  if (!tpl) fail(`unknown template: ${input.templateName}`);
  const room = await db
    .prepare('INSERT INTO rooms (slug, company, status, template_id, created_at) VALUES (?,?,?,?,?) RETURNING *')
    .bind(input.slug, input.company.trim(), status, tpl.id, now)
    .first<Room>();
  const names: string[] = JSON.parse(tpl.phases_json);
  await db.batch(
    names.map((name, i) =>
      db
        .prepare('INSERT INTO room_phases (room_id, name, position, status, started_at) VALUES (?,?,?,?,?)')
        .bind(room!.id, name, i, status === 'active' && i === 0 ? 'current' : 'upcoming', status === 'active' && i === 0 ? now : null),
    ),
  );
  return room!;
}

export const getRoomBySlug = (db: D1Like, slug: string) =>
  db.prepare('SELECT * FROM rooms WHERE slug = ?').bind(slug).first<Room>();
export const getRoom = (db: D1Like, id: number) => db.prepare('SELECT * FROM rooms WHERE id = ?').bind(id).first<Room>();
export const listRooms = async (db: D1Like) =>
  (await db.prepare('SELECT * FROM rooms ORDER BY created_at DESC, id DESC').all<Room>()).results;

const EDITABLE = [
  'company', 'intro', 'arena_channel', 'review_url', 'ask_visible', 'scope_deliverables',
  'scope_revisions', 'scope_process_line', 'pitch_refs_json', 'expires_at',
] as const;
export type RoomEditable = {[K in (typeof EDITABLE)[number]]: any};

export async function updateRoom(db: D1Like, id: number, patch: Partial<RoomEditable>): Promise<void> {
  const keys = Object.keys(patch);
  for (const k of keys) if (!(EDITABLE as readonly string[]).includes(k)) fail(`not editable: ${k}`);
  if (!keys.length) return;
  if ('pitch_refs_json' in patch) JSON.parse(String(patch.pitch_refs_json));
  await db
    .prepare(`UPDATE rooms SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
    .bind(...keys.map((k) => (patch as any)[k]), id)
    .run();
}

export async function setRoomStatus(db: D1Like, id: number, status: RoomStatus, now: string): Promise<void> {
  if (!STATUSES.includes(status)) fail(`invalid status: ${status}`);
  await db
    .prepare(`UPDATE rooms SET status = ?, closed_at = CASE WHEN ? = 'closed' THEN ? ELSE closed_at END WHERE id = ?`)
    .bind(status, status, now, id)
    .run();
  if (status === 'active') {
    const cur = await db.prepare(`SELECT id FROM room_phases WHERE room_id = ? AND status = 'current'`).bind(id).first();
    if (!cur) {
      const first = await db
        .prepare(`SELECT id FROM room_phases WHERE room_id = ? AND status = 'upcoming' ORDER BY position LIMIT 1`)
        .bind(id)
        .first();
      if (first) await setCurrentPhase(db, id, first.id, now);
    }
  }
}

// ---- People ----------------------------------------------------------------

export async function addPerson(
  db: D1Like,
  roomId: number,
  input: {name: string; email?: string},
  now: string,
): Promise<{person: Person; token: string}> {
  if (!input.name?.trim()) fail('name is required');
  const token = newToken();
  const person = await db
    .prepare('INSERT INTO room_people (room_id, name, email, token_hash, created_at) VALUES (?,?,?,?,?) RETURNING *')
    .bind(roomId, input.name.trim(), input.email ?? null, await hashToken(token), now)
    .first<Person>();
  return {person: person!, token};
}

export const revokePerson = (db: D1Like, personId: number) =>
  db.prepare('UPDATE room_people SET revoked = 1 WHERE id = ?').bind(personId).run();
export const listPeople = async (db: D1Like, roomId: number) =>
  (await db.prepare('SELECT * FROM room_people WHERE room_id = ? ORDER BY id').bind(roomId).all<Person>()).results;
export const getPersonByHash = (db: D1Like, hash: string) =>
  db.prepare('SELECT * FROM room_people WHERE token_hash = ?').bind(hash).first<Person>();

// ---- Phases ----------------------------------------------------------------

export const listPhases = async (db: D1Like, roomId: number) =>
  (await db.prepare('SELECT * FROM room_phases WHERE room_id = ? ORDER BY position, id').bind(roomId).all<Phase>()).results;

export async function addPhase(db: D1Like, roomId: number, name: string): Promise<Phase> {
  if (!name?.trim()) fail('name is required');
  return (await db
    .prepare(
      `INSERT INTO room_phases (room_id, name, position, status)
       VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM room_phases WHERE room_id = ?), 'upcoming') RETURNING *`,
    )
    .bind(roomId, name.trim(), roomId)
    .first<Phase>())!;
}

export async function renamePhase(db: D1Like, phaseId: number, name: string): Promise<void> {
  if (!name?.trim()) fail('name is required');
  await db.prepare('UPDATE room_phases SET name = ? WHERE id = ?').bind(name.trim(), phaseId).run();
}

export async function reorderPhases(db: D1Like, roomId: number, ids: number[]): Promise<void> {
  const have = (await listPhases(db, roomId)).map((p) => p.id).sort((a, b) => a - b);
  if ([...ids].sort((a, b) => a - b).join() !== have.join()) fail('order must list every phase of the room once');
  await db.batch(ids.map((id, i) => db.prepare('UPDATE room_phases SET position = ? WHERE id = ? AND room_id = ?').bind(i, id, roomId)));
}

export async function setCurrentPhase(db: D1Like, roomId: number, phaseId: number, now: string): Promise<void> {
  const target = await db.prepare('SELECT id FROM room_phases WHERE id = ? AND room_id = ?').bind(phaseId, roomId).first();
  if (!target) fail('phase is not in this room');
  await db.batch([
    db.prepare(`UPDATE room_phases SET status = 'done', ended_at = ? WHERE room_id = ? AND status = 'current' AND id != ?`).bind(now, roomId, phaseId),
    db.prepare(`UPDATE room_phases SET status = 'current', started_at = COALESCE(started_at, ?), ended_at = NULL WHERE id = ?`).bind(now, phaseId),
  ]);
}

// ---- Items -----------------------------------------------------------------

export async function addItem(
  db: D1Like,
  roomId: number,
  input: {phaseId: number; kind: ItemKind; originalKey?: string; clientKey?: string; url?: string; caption?: string},
  now: string,
): Promise<Item> {
  const {kind} = input;
  if (!ITEM_KINDS.includes(kind)) fail(`invalid kind: ${kind}`);
  if ((kind === 'sketch' || kind === 'image') && !(input.originalKey && input.clientKey)) fail(`${kind} needs an original and a client version`);
  if (kind === 'file' && !input.originalKey) fail('file needs an original');
  if ((kind === 'loom' || kind === 'portfolio') && !input.url) fail(`${kind} needs a url`);
  const phase = await db.prepare('SELECT id FROM room_phases WHERE id = ? AND room_id = ?').bind(input.phaseId, roomId).first();
  if (!phase) fail('phase is not in this room');
  // One transaction: take the room's next number and move the counter on.
  // The counter only rises, so a deleted item's number is never handed out again.
  const [ins] = await db.batch([
    db
      .prepare(
        `INSERT INTO room_items (room_id, phase_id, kind, number, original_key, client_key, url, caption, created_at)
         VALUES (?, ?, ?, (SELECT next_number FROM rooms WHERE id = ?), ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(roomId, input.phaseId, kind, roomId, input.originalKey ?? null, input.clientKey ?? null, input.url ?? null, input.caption ?? null, now),
    db.prepare('UPDATE rooms SET next_number = next_number + 1 WHERE id = ?').bind(roomId),
  ]);
  return ins.results![0] as Item;
}

export const deleteItem = (db: D1Like, itemId: number) =>
  db.prepare('UPDATE room_items SET deleted = 1 WHERE id = ?').bind(itemId).run();
export const replaceClientKey = (db: D1Like, itemId: number, clientKey: string) =>
  db.prepare('UPDATE room_items SET client_key = ? WHERE id = ?').bind(clientKey, itemId).run();
export const listItems = async (db: D1Like, roomId: number) =>
  (await db.prepare('SELECT * FROM room_items WHERE room_id = ? AND deleted = 0 ORDER BY number').bind(roomId).all<Item>()).results;
export const getItem = (db: D1Like, itemId: number) => db.prepare('SELECT * FROM room_items WHERE id = ?').bind(itemId).first<Item>();
export const getItemByNumber = (db: D1Like, roomId: number, number: number) =>
  db.prepare('SELECT * FROM room_items WHERE room_id = ? AND number = ? AND deleted = 0').bind(roomId, number).first<Item>();

// ---- Notes -----------------------------------------------------------------

export async function addNote(
  db: D1Like,
  roomId: number,
  input: {kind: NoteKind; source: NoteSource; body: string; phaseId?: number; authorPersonId?: number; itemNumbers?: number[]},
  now: string,
): Promise<Note> {
  if (!NOTE_KINDS.includes(input.kind)) fail(`invalid note kind: ${input.kind}`);
  if (!NOTE_SOURCES.includes(input.source)) fail(`invalid source: ${input.source}`);
  if (!input.body?.trim()) fail('body is required');
  if (input.authorPersonId != null && (input.kind !== 'note' || input.source !== 'page')) fail('clients can only add notes on the page');
  const note = await db
    .prepare('INSERT INTO room_notes (room_id, phase_id, kind, source, author_person_id, body, created_at) VALUES (?,?,?,?,?,?,?) RETURNING *')
    .bind(roomId, input.phaseId ?? null, input.kind, input.source, input.authorPersonId ?? null, input.body.trim(), now)
    .first<Note>();
  const nums = [...new Set((input.itemNumbers ?? []).filter((n) => Number.isInteger(n) && n > 0))];
  if (nums.length) await db.batch(nums.map((n) => db.prepare('INSERT INTO room_note_items (note_id, item_number) VALUES (?,?)').bind(note!.id, n)));
  return {...note!, itemNumbers: nums, supersededBy: null};
}

export async function confirmNote(
  db: D1Like,
  noteId: number,
  personId: number,
  now: string,
): Promise<'ok' | 'not-confirmable' | 'already' | 'superseded'> {
  const n = await db
    .prepare(
      `SELECT n.*, (SELECT id FROM room_notes s WHERE s.supersedes_id = n.id LIMIT 1) AS superseded_by
       FROM room_notes n JOIN room_people p ON p.room_id = n.room_id AND p.id = ? AND p.revoked = 0
       WHERE n.id = ?`,
    )
    .bind(personId, noteId)
    .first();
  if (!n || n.author_person_id != null || !['decision', 'change_request'].includes(n.kind)) return 'not-confirmable';
  if (n.superseded_by) return 'superseded';
  if (n.status === 'confirmed') return 'already';
  await db
    .prepare(`UPDATE room_notes SET status = 'confirmed', confirmed_by_person_id = ?, confirmed_at = ? WHERE id = ? AND status != 'confirmed'`)
    .bind(personId, now, noteId)
    .run();
  return 'ok';
}

const getNote = (db: D1Like, id: number) => db.prepare('SELECT * FROM room_notes WHERE id = ?').bind(id).first();

export async function supersedeNote(db: D1Like, noteId: number, input: {body: string; scopeNote?: string}, now: string): Promise<Note> {
  const old = await getNote(db, noteId);
  if (!old) fail('no such note');
  const next = await addNote(db, old.room_id, {kind: old.kind, source: old.source === 'page' ? 'call' : old.source, body: input.body, phaseId: old.phase_id ?? undefined}, now);
  await db.prepare('UPDATE room_notes SET supersedes_id = ?, scope_note = ? WHERE id = ?').bind(noteId, input.scopeNote ?? old.scope_note ?? null, next.id).run();
  return {...next, supersedes_id: noteId};
}

export async function markOutsideScope(db: D1Like, noteId: number, scopeNote: string): Promise<void> {
  const n = await getNote(db, noteId);
  if (!n) fail('no such note');
  if (n.status === 'confirmed') fail('a confirmed note is locked');
  await db.prepare(`UPDATE room_notes SET kind = 'change_request', status = 'open', scope_note = ? WHERE id = ?`).bind(scopeNote, noteId).run();
}

export async function setNoteStatus(db: D1Like, noteId: number, status: 'open' | 'addressed'): Promise<void> {
  if (status !== 'open' && status !== 'addressed') fail('invalid status');
  const n = await getNote(db, noteId);
  if (!n) fail('no such note');
  if (n.status === 'confirmed') fail('a confirmed note is locked');
  await db.prepare('UPDATE room_notes SET status = ? WHERE id = ?').bind(status, noteId).run();
}

export async function listNotes(db: D1Like, roomId: number): Promise<Note[]> {
  const notes = (await db
    .prepare(
      `SELECT n.*, (SELECT s.id FROM room_notes s WHERE s.supersedes_id = n.id LIMIT 1) AS superseded_by,
              (SELECT group_concat(item_number) FROM (SELECT item_number FROM room_note_items WHERE note_id = n.id ORDER BY item_number)) AS item_list
       FROM room_notes n WHERE n.room_id = ? ORDER BY n.created_at, n.id`,
    )
    .bind(roomId)
    .all()).results;
  return notes.map(({superseded_by, item_list, ...n}: any) => ({
    ...n,
    supersededBy: superseded_by ?? null,
    itemNumbers: item_list ? String(item_list).split(',').map(Number) : [],
  }));
}

// ---- Picks, views, referrals, feedback ------------------------------------

export async function togglePick(db: D1Like, personId: number, itemId: number, now: string): Promise<boolean> {
  const del = await db.prepare('DELETE FROM room_picks WHERE person_id = ? AND item_id = ?').bind(personId, itemId).run();
  if (del.meta?.changes) return false;
  await db.prepare('INSERT INTO room_picks (person_id, item_id, created_at) VALUES (?,?,?)').bind(personId, itemId, now).run();
  return true;
}

export const listPicks = async (db: D1Like, personId: number) =>
  (await db
    .prepare('SELECT i.number FROM room_picks p JOIN room_items i ON i.id = p.item_id AND i.deleted = 0 WHERE p.person_id = ? ORDER BY i.number')
    .bind(personId)
    .all<{number: number}>()).results.map((r) => r.number);

export async function recordRoomOpen(db: D1Like, personId: number, now: string): Promise<boolean> {
  const r = await db.prepare('UPDATE room_people SET first_opened_at = ? WHERE id = ? AND first_opened_at IS NULL').bind(now, personId).run();
  return !!r.meta?.changes;
}

export async function recordPhaseOpen(db: D1Like, personId: number, phaseId: number, now: string): Promise<boolean> {
  const r = await db
    .prepare('INSERT OR IGNORE INTO room_phase_views (person_id, phase_id, first_opened_at) VALUES (?,?,?)')
    .bind(personId, phaseId, now)
    .run();
  return !!r.meta?.changes;
}

export async function addReferral(db: D1Like, roomId: number, personId: number, input: {name: string; contact: string}, now: string) {
  if (!input.name?.trim() || !input.contact?.trim()) fail('name and contact are required');
  await db.prepare('INSERT INTO room_referrals (room_id, person_id, name, contact, created_at) VALUES (?,?,?,?,?)')
    .bind(roomId, personId, input.name.trim(), input.contact.trim(), now).run();
}

export async function addFeedback(db: D1Like, roomId: number, personId: number, body: string, now: string) {
  if (!body?.trim()) fail('body is required');
  await db.prepare('INSERT INTO room_feedback (room_id, person_id, body, created_at) VALUES (?,?,?,?)').bind(roomId, personId, body.trim(), now).run();
}

export const listReferrals = async (db: D1Like, roomId: number) =>
  (await db.prepare('SELECT * FROM room_referrals WHERE room_id = ? ORDER BY id').bind(roomId).all()).results;
export const listFeedback = async (db: D1Like, roomId: number) =>
  (await db.prepare('SELECT * FROM room_feedback WHERE room_id = ? ORDER BY id').bind(roomId).all()).results;

// ---- Templates and settings -------------------------------------------------

export const listTemplates = async (db: D1Like) =>
  (await db.prepare('SELECT * FROM room_templates ORDER BY id').all()).results.map((t: any) => ({...t, phases: JSON.parse(t.phases_json)}));

export async function saveTemplate(db: D1Like, name: string, phases: string[]): Promise<void> {
  if (!name?.trim() || !Array.isArray(phases) || !phases.length || phases.some((p) => !String(p).trim())) fail('a template needs a name and phases');
  await db
    .prepare('INSERT INTO room_templates (name, phases_json) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET phases_json = excluded.phases_json')
    .bind(name.trim(), JSON.stringify(phases.map((p) => String(p).trim())))
    .run();
}

export const getSetting = (db: D1Like, key: string) => db.prepare('SELECT value FROM room_settings WHERE key = ?').bind(key).first<string>('value');
export const putSetting = (db: D1Like, key: string, value: string) =>
  db.prepare('INSERT INTO room_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
