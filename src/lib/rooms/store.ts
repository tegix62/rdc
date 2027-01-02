/*
  CLIENT ROOMS: EVERY READ AND WRITE OF THE D1 TABLES IN db/rooms.sql.

  Takes the database as its first argument (a D1 binding in production,
  scripts/lib/fake-d1.mjs in tests), so nothing here knows about requests,
  cookies or Cloudflare. Rules the spec fixes are enforced here, once:
  numbers never move, one current phase, confirmed notes are locked.

  Spec: docs/superpowers/specs/2026-12-03-client-rooms-design.md
*/
import {derivedToken, hashToken, newToken} from './tokens.ts';
import {parseDeck, validateDeck, validateLabels, validateLayout} from './deckData.ts';
import {defaultOrder, parseBlocks, cleanHand, validateBlocks, stripCoverTitle, validateSetups, type BlockSpec, type Setup} from './deck/blocks.ts';
import {layoutOf} from './deck/steer.ts';
import {validateSuggestions} from './deck/suggestions.ts';

export type RoomStatus = 'pitch' | 'active' | 'closed' | 'off';
export type ItemKind = 'sketch' | 'image' | 'loom' | 'file' | 'text';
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

const ITEM_KINDS: ItemKind[] = ['sketch', 'image', 'loom', 'file', 'text'];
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
  if (input.status === 'pitch') fail('pitch is retired');
  if (!input.company?.trim()) fail('company is required');
  const status = input.status ?? 'active';
  const tpl = await db.prepare('SELECT id, phases_json, order_json FROM room_templates WHERE name = ?').bind(input.templateName).first();
  if (!tpl) fail(`unknown template: ${input.templateName}`);
  const room = await db
    .prepare('INSERT INTO rooms (slug, company, status, template_id, created_at, order_json) VALUES (?,?,?,?,?,?) RETURNING *')
    .bind(input.slug, input.company.trim(), status, tpl.id, now, tpl.order_json || '')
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

/** What a new deck starts with: a cover, Text and Media, its pictures unnumbered. */
const DECK_ORDER = '[{"id":"b1","type":"cover"},{"id":"b2","type":"words"},{"id":"b3","type":"set","numbers":false}]';

/**
 * A deck (the Presentation tab): a room with no client, for presenting work and saving it as a PDF. It has one update,
 * never sent, and an address nobody is given. Only this names the `deck` column, so rooms still work before
 * db/rooms-2027-01-02-deck.sql has been run.
 */
export async function createDeck(db: D1Like, name: string, now: string): Promise<Room> {
  if (!name?.trim()) fail('a name is required');
  const slug = `deck-${(await hashToken(newToken())).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 12)}`;
  let room: Room | null = null;
  try {
    room = await db
      .prepare('INSERT INTO rooms (slug, company, status, created_at, order_json, deck) VALUES (?,?,?,?,?,1) RETURNING *')
      .bind(slug, name.trim(), 'active', now, DECK_ORDER)
      .first<Room>();
  } catch (e) {
    if (/deck/i.test(String(e))) fail('Decks need the database update first: db/rooms-2027-01-02-deck.sql (docs/rooms-setup.md).');
    throw e;
  }
  await db.prepare("INSERT INTO room_phases (room_id, name, position, status, started_at) VALUES (?, 'Deck', 0, 'current', ?)").bind(room!.id, now).run();
  return room!;
}

export const getRoomBySlug = (db: D1Like, slug: string) =>
  db.prepare('SELECT * FROM rooms WHERE slug = ?').bind(slug).first<Room>();
export const getRoom = (db: D1Like, id: number) => db.prepare('SELECT * FROM rooms WHERE id = ?').bind(id).first<Room>();
export const listRooms = async (db: D1Like) =>
  (await db.prepare('SELECT * FROM rooms ORDER BY created_at DESC, id DESC').all<Room>()).results;

const EDITABLE = [
  'company', 'intro', 'arena_channel', 'review_url', 'ask_visible', 'scope_deliverables',
  'scope_revisions', 'scope_process_line', 'expires_at',
  'labels_json', 'deck_json', 'order_json', 'project_start', 'pay_url', 'cadence_days',
] as const;
export type RoomEditable = {[K in (typeof EDITABLE)[number]]: any};

/** A link Chris pastes in: http or https only, so a room never carries a javascript: or other scheme. */
export function cleanUrl(v: unknown, label: string): string | null {
  if (v == null || v === '') return null;
  const t = String(v).trim();
  if (t.length > 1000 || !/^https?:\/\/[^\s]+$/i.test(t)) fail(`${label} must be a web link starting with http:// or https://`);
  return t;
}

/** An Are.na channel: a web link or a bare channel name, never another scheme. */
function cleanChannel(v: unknown): string | null {
  if (v == null || v === '') return null;
  const t = String(v).trim();
  if (/^[a-z0-9][a-z0-9_-]{0,200}$/i.test(t)) return t;
  return cleanUrl(t, 'The Are.na channel');
}

function cleanDate(v: unknown, label: string): string | null {
  if (v == null || v === '') return null;
  const t = String(v).trim();
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(t) && new Date(t + 'T00:00:00Z').toISOString().slice(0, 10) === t;
  if (!ok) fail(`${label} must be a date like 2026-03-02`);
  return t;
}

export async function updateRoom(db: D1Like, id: number, patch: Partial<RoomEditable>): Promise<void> {
  const keys = Object.keys(patch);
  for (const k of keys) if (!(EDITABLE as readonly string[]).includes(k)) fail(`not editable: ${k}`);
  if (!keys.length) return;
  if ('pay_url' in patch) patch = {...patch, pay_url: cleanUrl(patch.pay_url, 'The payment link')};
  if ('review_url' in patch) patch = {...patch, review_url: cleanUrl(patch.review_url, 'The review link')};
  if ('arena_channel' in patch) patch = {...patch, arena_channel: cleanChannel(patch.arena_channel)};
  if ('cadence_days' in patch) {
    const v = patch.cadence_days;
    if (v !== null && typeof v !== 'number' && typeof v !== 'string') fail('Update every must be a whole number of days, 1 to 90.');
    const n = v === null || v === '' ? null : Number(v);
    if (n !== null && !(Number.isInteger(n) && n >= 1 && n <= 90)) fail('Update every must be a whole number of days, 1 to 90.');
    patch = {...patch, cadence_days: n};
  }
  if ('project_start' in patch) patch = {...patch, project_start: cleanDate(patch.project_start, 'The start date')};
  if ('labels_json' in patch) patch = {...patch, labels_json: validateLabels(String(patch.labels_json))};
  if ('deck_json' in patch) patch = {...patch, deck_json: validateDeck(String(patch.deck_json), {partial: false})};
  if ('order_json' in patch) patch = {...patch, order_json: patch.order_json === '' ? '' : JSON.stringify(stripCoverTitle(JSON.parse(validateBlocks(String(patch.order_json)))))};
  await db
    .prepare(`UPDATE rooms SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
    .bind(...keys.map((k) => (patch as any)[k]), id)
    .run();
}

export async function setRoomStatus(db: D1Like, id: number, status: RoomStatus, now: string): Promise<void> {
  if (!STATUSES.includes(status)) fail(`invalid status: ${status}`);
  if (status === 'pitch') fail('pitch is retired');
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
  secret?: string,
): Promise<{person: Person; token: string}> {
  if (!input.name?.trim()) fail('name is required');
  let token = newToken();
  const person = await db
    .prepare('INSERT INTO room_people (room_id, name, email, token_hash, created_at) VALUES (?,?,?,?,?) RETURNING *')
    .bind(roomId, input.name.trim(), input.email ?? null, await hashToken(token), now)
    .first<Person>();
  if (secret) {
    token = await derivedToken(secret, person!.id, 1);
    await db.prepare('UPDATE room_people SET token_hash = ? WHERE id = ?').bind(await hashToken(token), person!.id).run();
  }
  return {person: person!, token};
}

/**
 * Chris opens any room as a client without adding himself: one reserved person per room, hidden from the people
 * list, who never triggers an "opened" email. Each call gives a fresh link and the previous one stops working.
 */
export const PREVIEW_PERSON = 'Chris (preview)';
export async function previewToken(db: D1Like, roomId: number, now: string): Promise<string> {
  const token = newToken();
  const existing = await db.prepare('SELECT id FROM room_people WHERE room_id = ? AND name = ?').bind(roomId, PREVIEW_PERSON).first<{id: number}>();
  if (!existing) return (await addPerson(db, roomId, {name: PREVIEW_PERSON}, now)).token;
  await db.prepare('UPDATE room_people SET token_hash = ?, revoked = 0 WHERE id = ?').bind(await hashToken(token), existing.id).run();
  return token;
}

/**
 * A person's link for Copy link. With a secret it is the same link every time (and only changes when `fresh` asks
 * for a new one, which retires the old). Without one, each call makes a new random link, as before.
 * A revoked person stays revoked.
 */
export async function relinkPerson(db: D1Like, personId: number, opts: {secret?: string; fresh?: boolean} = {}): Promise<{token: string; roomId: number} | null> {
  const p = await db.prepare('SELECT id, room_id, link_version FROM room_people WHERE id = ?').bind(personId).first<{id: number; room_id: number; link_version: number}>();
  if (!p) return null;
  let token: string;
  let version = p.link_version;
  if (opts.secret) {
    if (opts.fresh) version += 1;
    token = await derivedToken(opts.secret, p.id, version);
  } else token = newToken();
  await db.prepare('UPDATE room_people SET token_hash = ?, link_version = ? WHERE id = ?').bind(await hashToken(token), version, p.id).run();
  return {token, roomId: p.room_id};
}

export async function setContractUrl(db: D1Like, personId: number, url: string | null): Promise<void> {
  const clean = cleanUrl(url, 'The contract link');
  // a different link is a different contract: an old signed date does not carry over
  const r = await db.prepare('UPDATE room_people SET contract_url = ?, contract_signed_at = CASE WHEN contract_url IS ? THEN contract_signed_at ELSE NULL END WHERE id = ?').bind(clean, clean, personId).run();
  if (!r.meta?.changes) fail('no such person');
}

/** Chris taps Mark signed (or Undo). Level 1: nothing is checked with Adobe; the date is his word. */
export async function setContractSigned(db: D1Like, personId: number, signed: boolean, now: string): Promise<void> {
  // one statement, so a link cleared at the same moment cannot leave a signed date with no link
  const r = await db.prepare(`UPDATE room_people SET contract_signed_at = ? WHERE id = ?${signed ? ' AND contract_url IS NOT NULL' : ''}`).bind(signed ? now : null, personId).run();
  if (r.meta?.changes) return;
  if (!(await db.prepare('SELECT id FROM room_people WHERE id = ?').bind(personId).first())) fail('no such person');
  fail('Add a contract link first.');
}

/*
  Mark paid (Chris, 2026-12-24), beside Mark signed: his word, nothing is checked. Payment belongs to the room, not to a
  person. Kept in room_settings, with the link it was marked for, the room's own or else the shared one: a new link is a
  new payment (the final one after a deposit), so an old Paid does not carry over. Marks saved before the shared link was
  kept have no address: they stand while the room has no link of its own.
*/
export async function getPaid(db: D1Like, room: {id: number; pay_url?: string | null}): Promise<string | null> {
  try {
    const p = JSON.parse((await getSetting(db, `paid:${room.id}`)) || 'null') as {at: string; url: string | null} | null;
    if (!p?.at) return null;
    if (p.url === null) return room.pay_url ? null : p.at;
    return p.url === (room.pay_url || (await getSetting(db, 'pay_url')) || null) ? p.at : null;
  } catch {
    return null;
  }
}
export async function setPaid(db: D1Like, room: {id: number; pay_url?: string | null}, paid: boolean, now: string): Promise<void> {
  const url = room.pay_url || (await getSetting(db, 'pay_url')) || null;
  if (paid && !url) fail('Add a payment link first.');
  await putSetting(db, `paid:${room.id}`, paid ? JSON.stringify({at: now, url}) : '');
}

/** The unrevoked person of this room with this email (any case), never Chris's preview person. */
export async function findPersonByEmail(db: D1Like, roomId: number, email: string): Promise<(Person & {link_version: number; link_emailed_at: string | null}) | null> {
  return db
    .prepare('SELECT * FROM room_people WHERE room_id = ? AND lower(email) = lower(?) AND revoked = 0 AND name != ? ORDER BY id LIMIT 1')
    .bind(roomId, email.trim(), PREVIEW_PERSON)
    .first<any>();
}

/*
  How often "email me my link" may email anyone, kept in room_settings (no table of its own): a person's link at most
  once an hour and three times a day, and no more than 20 across all rooms in a day, so a stranger who knows a client's
  address cannot fill their inbox, or run up the email bill, by asking over and over.
*/
export const LINK_MAIL_GAP_MS = 60 * 60 * 1000;
export const LINK_MAIL_PER_DAY = 3;
export const LINK_MAIL_ALL_PER_DAY = 20;
export async function takeLinkMailSlot(db: D1Like, personId: number, now: string): Promise<boolean> {
  const t = Date.parse(now);
  const recent = async (key: string): Promise<number[]> => {
    try {
      return (JSON.parse((await getSetting(db, key)) || '[]') as number[]).filter((x) => Number.isFinite(x) && t - x < 24 * 3600_000);
    } catch {
      return [];
    }
  };
  const mine = await recent(`link-mail:${personId}`);
  const all = await recent('link-mail:all');
  if (mine.length >= LINK_MAIL_PER_DAY || all.length >= LINK_MAIL_ALL_PER_DAY) return false;
  if (mine.length && t - Math.max(...mine) < LINK_MAIL_GAP_MS) return false;
  await putSetting(db, `link-mail:${personId}`, JSON.stringify([...mine, t]));
  await putSetting(db, 'link-mail:all', JSON.stringify([...all, t]));
  return true;
}

export const markLinkEmailed = (db: D1Like, personId: number, now: string) =>
  db.prepare('UPDATE room_people SET link_emailed_at = ? WHERE id = ?').bind(now, personId).run();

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

export type PhasePlan = {fromWeek: number | null; toWeek: number | null; note?: string | null};

function cleanPlan(plan: PhasePlan): {from: number | null; to: number | null; note: string | null} {
  const {fromWeek: a, toWeek: b} = plan;
  const whole = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 104;
  if (a == null && b == null) return {from: null, to: null, note: plan.note?.trim() ? cleanNote(plan.note) : null};
  if (!whole(a) || !whole(b)) fail('A stage plan needs a first and last week, whole numbers from 1 to 104.');
  if ((a as number) > (b as number)) fail('A stage cannot end before it starts.');
  return {from: a as number, to: b as number, note: plan.note?.trim() ? cleanNote(plan.note) : null};
}
const cleanNote = (n: string) => {
  const t = n.trim();
  if (t.length > 300) fail('A stage line is at most 300 characters.');
  return t;
};

export async function setPhasePlan(db: D1Like, phaseId: number, plan: PhasePlan): Promise<void> {
  const c = cleanPlan(plan);
  const r = await db.prepare('UPDATE room_phases SET plan_from_week = ?, plan_to_week = ?, plan_note = ? WHERE id = ?').bind(c.from, c.to, c.note, phaseId).run();
  if (!r.meta?.changes) fail('no such phase');
}

/** What the paste screen writes once Chris presses "Use this". Validates everything first, then writes. */
export async function applyScope(
  db: D1Like,
  roomId: number,
  input: {deliverables?: string | null; revisions?: string | null; processLine?: string | null; projectStart?: string | null; stages?: ({name: string} & PhasePlan)[]},
): Promise<Phase[]> {
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const start = cleanDate(input.projectStart, 'The start date');
  const stages = (input.stages ?? []).map((s) => {
    if (!s.name?.trim()) fail('name is required');
    return {name: s.name.trim(), plan: cleanPlan(s)};
  });
  const patch: Record<string, string> = {};
  if (text(input.deliverables)) patch.scope_deliverables = text(input.deliverables)!;
  if (text(input.revisions)) patch.scope_revisions = text(input.revisions)!;
  if (text(input.processLine)) patch.scope_process_line = text(input.processLine)!;
  if (start) patch.project_start = start;
  if (Object.keys(patch).length) await updateRoom(db, roomId, patch);
  for (const s of stages) {
    const have = (await listPhases(db, roomId)).find((p) => p.name.trim().toLowerCase() === s.name.toLowerCase());
    if (have) {
      // A pasted stage without weeks or a line never wipes what Chris set by hand.
      const from = s.plan.from ?? have.plan_from_week ?? null;
      const to = s.plan.to ?? have.plan_to_week ?? null;
      const note = s.plan.note ?? have.plan_note ?? null;
      await db.prepare('UPDATE room_phases SET plan_from_week = ?, plan_to_week = ?, plan_note = ? WHERE id = ?').bind(from, to, note, have.id).run();
      continue;
    }
    const ph = await addPhase(db, roomId, s.name);
    await db.prepare('UPDATE room_phases SET plan_from_week = ?, plan_to_week = ?, plan_note = ? WHERE id = ?').bind(s.plan.from, s.plan.to, s.plan.note, ph.id).run();
  }
  return listPhases(db, roomId);
}

export async function removePhase(db: D1Like, phaseId: number): Promise<void> {
  const ph = await db.prepare('SELECT * FROM room_phases WHERE id = ?').bind(phaseId).first<Phase>();
  if (!ph) fail('no such phase');
  if (ph.status === 'current') fail('The current phase cannot be removed.');
  if (await db.prepare('SELECT id FROM room_updates WHERE phase_id = ? LIMIT 1').bind(phaseId).first()) fail('A phase an update uses cannot be removed.');
  if (await db.prepare('SELECT id FROM room_items WHERE phase_id = ? LIMIT 1').bind(phaseId).first()) fail('A phase that holds items cannot be removed.');
  if (await db.prepare('SELECT id FROM room_notes WHERE phase_id = ? LIMIT 1').bind(phaseId).first()) fail('A phase that holds notes cannot be removed.');
  // the record of who opened the stage goes with it: the database will not delete a stage something points at
  await db.batch([
    db.prepare('DELETE FROM room_phase_views WHERE phase_id = ?').bind(phaseId),
    db.prepare('DELETE FROM room_phases WHERE id = ?').bind(phaseId),
  ]);
  const rest = await listPhases(db, ph.room_id);
  await db.batch(rest.map((p, i) => db.prepare('UPDATE room_phases SET position = ? WHERE id = ?').bind(i, p.id)));
}

export async function renamePhase(db: D1Like, phaseId: number, name: string): Promise<void> {
  if (!name?.trim()) fail('name is required');
  await db.prepare('UPDATE room_phases SET name = ? WHERE id = ?').bind(name.trim(), phaseId).run();
}

export async function reorderPhases(db: D1Like, roomId: number, ids: number[], now = new Date().toISOString()): Promise<void> {
  const have = (await listPhases(db, roomId)).map((p) => p.id).sort((a, b) => a - b);
  if ([...ids].sort((a, b) => a - b).join() !== have.join()) fail('order must list every phase of the room once');
  await db.batch(ids.map((id, i) => db.prepare('UPDATE room_phases SET position = ? WHERE id = ? AND room_id = ?').bind(i, id, roomId)));
  // done / current / upcoming follow positions: put them back in line with the latest sent update
  await syncProgress(db, roomId, now);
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

const UPLOAD_KEY = /^[A-Za-z0-9_-]{1,80}$/;

/** Sets numbers aside for an upload batch. They are used by addItem({number}); one never used is a gap, like a deleted sketch. */
export async function reserveNumbers(db: D1Like, roomId: number, kind: 'sketch' | 'image' | 'file', count: number, now: string): Promise<number[]> {
  if (!['sketch', 'image', 'file'].includes(kind)) fail(`invalid kind: ${kind}`);
  if (!Number.isInteger(count) || count < 1 || count > 500) fail('count must be a whole number, 1 to 500');
  const counter = kind === 'sketch' ? 'next_number' : 'next_other_number';
  // ONE transaction (two statements, however many numbers): note the holds from the counter as it is, then move the counter on
  const [, upd] = await db.batch([
    db
      .prepare(
        `INSERT INTO room_number_holds (room_id, number, kind, created_at)
         WITH RECURSIVE s(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM s WHERE i < ? - 1)
         SELECT r.id, r.${counter} + s.i, ?, ? FROM rooms r, s WHERE r.id = ?`,
      )
      .bind(count, kind, now, roomId),
    db.prepare(`UPDATE rooms SET ${counter} = ${counter} + ? WHERE id = ? RETURNING ${counter} AS n`).bind(count, roomId),
  ]);
  const end = (upd.results![0] as {n: number}).n;
  const numbers = Array.from({length: count}, (_, i) => end - count + i);
  return numbers;
}

export async function addItem(
  db: D1Like,
  roomId: number,
  input: {phaseId: number; kind: ItemKind; originalKey?: string; clientKey?: string; url?: string; caption?: string; updateId?: number; width?: number; height?: number; uploadKey?: string; number?: number; originalLater?: boolean},
  now: string,
): Promise<Item & {replayed?: true}> {
  const {kind} = input;
  if (!ITEM_KINDS.includes(kind)) fail(`invalid kind: ${kind}`);
  if (input.uploadKey != null && !UPLOAD_KEY.test(input.uploadKey)) fail('uploadKey must be 1 to 80 letters, digits, dashes or underscores');
  // the same file sent again (a lost response) is the item that is already there
  if (input.uploadKey != null) {
    const had = await db.prepare('SELECT * FROM room_items WHERE room_id = ? AND upload_key = ? AND deleted = 0').bind(roomId, input.uploadKey).first<Item>();
    if (had) return {...had, replayed: true};
  }
  const later = !!input.originalLater && (kind === 'sketch' || kind === 'image');
  if ((kind === 'sketch' || kind === 'image') && !((input.originalKey || later) && input.clientKey)) fail(`${kind} needs an original and a client version`);
  if (kind === 'file' && !input.originalKey) fail('file needs an original');
  if (kind === 'loom' && !input.url) fail(`${kind} needs a url`);
  if (kind === 'loom') input = {...input, url: cleanUrl(input.url, `The ${kind} link`) ?? undefined};
  const phase = await db.prepare('SELECT id FROM room_phases WHERE id = ? AND room_id = ?').bind(input.phaseId, roomId).first();
  if (!phase) fail('phase is not in this room');
  for (const k of ['width', 'height'] as const) {
    const v = input[k];
    if (v != null && !(Number.isInteger(v) && v > 0 && v <= 20000)) fail(`${k} must be a whole number of pixels, 1 to 20000`);
  }
  if (input.updateId != null) await updateInRoom(db, input.updateId, roomId);
  if (input.number != null) {
    const hold = await db.prepare('SELECT kind FROM room_number_holds WHERE room_id = ? AND number = ?').bind(roomId, input.number).first<{kind: string}>();
    if (!hold || hold.kind !== kind) fail('that number is not reserved for this room');
  }
  const cols = '(room_id, phase_id, kind, number, original_key, client_key, url, caption, created_at, update_id, width, height, upload_key, original_saved)';
  const vals = [input.phaseId, kind, input.originalKey ?? null, input.clientKey ?? null, input.url ?? null, input.caption ?? null, now, input.updateId ?? null, input.width ?? null, input.height ?? null, input.uploadKey ?? null, input.originalKey || !later ? 1 : 0];
  if (input.number != null) {
    // a held number: take it, release the hold; the counter already moved when it was reserved
    const [ins] = await db.batch([
      db.prepare(`INSERT INTO room_items ${cols} VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`).bind(roomId, vals[0], vals[1], input.number, ...vals.slice(2)),
      db.prepare('DELETE FROM room_number_holds WHERE room_id = ? AND number = ?').bind(roomId, input.number),
    ]);
    return ins.results![0] as Item;
  }
  // One transaction: take the room's next number and move the counter on.
  // The counter only rises, so a deleted item's number is never handed out again.
  // Sketches have their own run (1, 2, 3, the numbers clients quote); everything else starts at OTHER_BASE.
  const counter = kind === 'sketch' ? 'next_number' : 'next_other_number';
  const [ins] = await db.batch([
    db
      .prepare(
        `INSERT INTO room_items ${cols}
         VALUES (?, ?, ?, (SELECT ${counter} FROM rooms WHERE id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(roomId, vals[0], vals[1], roomId, ...vals.slice(2)),
    db.prepare(`UPDATE rooms SET ${counter} = ${counter} + 1 WHERE id = ?`).bind(roomId),
  ]);
  return ins.results![0] as Item;
}

/** The full original arrives after the small copy. Returns the key it replaced, so the caller can delete that object. */
export async function attachOriginal(db: D1Like, itemId: number, originalKey: string): Promise<{replaced: string | null}> {
  // compare-and-set on the key we read, so two attaches at once each learn which key they replaced
  for (let tries = 0; tries < 5; tries++) {
    const it = await getItem(db, itemId);
    if (!it || it.deleted) fail('no such item');
    if (!['sketch', 'image', 'file'].includes(it!.kind)) fail('only sketches, images and final files have an original');
    const old = (it!.original_key as string | null) ?? null;
    const done = await db.prepare('UPDATE room_items SET original_key = ?, original_saved = 1 WHERE id = ? AND deleted = 0 AND original_key IS ? RETURNING id').bind(originalKey, itemId, old).first();
    if (done) return {replaced: old};
  }
  return fail('that original is being changed right now, try again');
}

export const deleteItem = (db: D1Like, itemId: number) =>
  // the upload key goes too: the same file may be sent into this room again
  db.prepare('UPDATE room_items SET deleted = 1, upload_key = NULL WHERE id = ?').bind(itemId).run();
export const replaceClientKey = (db: D1Like, itemId: number, clientKey: string) =>
  db.prepare('UPDATE room_items SET client_key = ? WHERE id = ?').bind(clientKey, itemId).run();
export const listItems = async (db: D1Like, roomId: number) =>
  (await db.prepare('SELECT * FROM room_items WHERE room_id = ? AND deleted = 0 ORDER BY number').bind(roomId).all<Item>()).results;
export const getItem = (db: D1Like, itemId: number) => db.prepare('SELECT * FROM room_items WHERE id = ?').bind(itemId).first<Item>();

// ---- Notes -----------------------------------------------------------------

export async function addNote(
  db: D1Like,
  roomId: number,
  input: {kind: NoteKind; source: NoteSource; body: string; phaseId?: number; authorPersonId?: number; itemNumbers?: number[]; updateId?: number; isQuestion?: boolean},
  now: string,
): Promise<Note> {
  if (!NOTE_KINDS.includes(input.kind)) fail(`invalid note kind: ${input.kind}`);
  if (!NOTE_SOURCES.includes(input.source)) fail(`invalid source: ${input.source}`);
  if (!input.body?.trim()) fail('body is required');
  if (input.authorPersonId != null && (input.kind !== 'note' || input.source !== 'page')) fail('clients can only add notes on the page');
  if (input.isQuestion && (input.kind !== 'decision' || input.authorPersonId != null)) fail('only a decision Chris writes can be a question');
  if (input.updateId != null) await updateInRoom(db, input.updateId, roomId);
  const note = await db
    .prepare('INSERT INTO room_notes (room_id, phase_id, kind, source, author_person_id, body, created_at, update_id, is_question) VALUES (?,?,?,?,?,?,?,?,?) RETURNING *')
    .bind(roomId, input.phaseId ?? null, input.kind, input.source, input.authorPersonId ?? null, input.body.trim(), now, input.updateId ?? null, input.isQuestion ? 1 : 0)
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
  // A question is answered Yes / No (answerQuestion), never confirmed by a client: confirming would lock it unanswered.
  if (!n || n.author_person_id != null || !['decision', 'change_request'].includes(n.kind) || n.is_question) return 'not-confirmable';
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
  const next = await addNote(db, old.room_id, {kind: old.kind, source: old.source === 'page' ? 'call' : old.source, body: input.body, phaseId: old.phase_id ?? undefined, updateId: old.update_id ?? undefined, isQuestion: !!old.is_question}, now);
  await db.prepare('UPDATE room_notes SET supersedes_id = ?, scope_note = ? WHERE id = ?').bind(noteId, input.scopeNote ?? old.scope_note ?? null, next.id).run();
  return {...next, supersedes_id: noteId};
}

export async function markOutsideScope(db: D1Like, noteId: number, scopeNote: string): Promise<void> {
  const n = await getNote(db, noteId);
  if (!n) fail('no such note');
  if (n.status === 'confirmed') fail('a confirmed note is locked');
  await db.prepare(`UPDATE room_notes SET kind = 'change_request', status = 'open', scope_note = ? WHERE id = ?`).bind(scopeNote, noteId).run();
}

/** Chris takes back a question he added to a draft, before anyone has seen or answered it. */
export async function deleteDraftQuestion(db: D1Like, noteId: number): Promise<void> {
  const n = await db
    .prepare(
      `SELECT n.id FROM room_notes n JOIN room_updates u ON u.id = n.update_id
       WHERE n.id = ? AND n.is_question = 1 AND n.answer IS NULL AND u.status = 'draft'
         AND NOT EXISTS (SELECT 1 FROM room_notes s WHERE s.supersedes_id = n.id)`,
    )
    .bind(noteId)
    .first();
  if (!n) fail('Only an unanswered question on a draft can be removed.');
  await db.batch([
    db.prepare('DELETE FROM room_note_items WHERE note_id = ?').bind(noteId),
    db.prepare('UPDATE room_updates SET quote_note_id = NULL WHERE quote_note_id = ?').bind(noteId),
    db.prepare('DELETE FROM room_notes WHERE id = ?').bind(noteId),
  ]);
}

/** A question's wording, typed on the page. Until the update is sent: after that the client may have answered it. */
export async function rewordQuestion(db: D1Like, noteId: number, body: string): Promise<void> {
  if (!body.trim()) fail('body is required');
  const n = await db
    .prepare(
      `SELECT n.id FROM room_notes n JOIN room_updates u ON u.id = n.update_id
       WHERE n.id = ? AND n.is_question = 1 AND n.answer IS NULL AND u.status = 'draft'
         AND NOT EXISTS (SELECT 1 FROM room_notes s WHERE s.supersedes_id = n.id)`,
    )
    .bind(noteId)
    .first();
  if (!n) fail('Only an unanswered question on a draft can be reworded.');
  await db.prepare('UPDATE room_notes SET body = ? WHERE id = ?').bind(body.trim(), noteId).run();
}

/** A final file's name as the client sees and downloads it. The ending it came with stays. */
export async function renameFile(db: D1Like, itemId: number, name: string): Promise<void> {
  const item = await getItem(db, itemId);
  if (!item || item.deleted || item.kind !== 'file') fail('Only a final file can be renamed.');
  let caption = name.trim().slice(0, 160);
  if (!caption) fail('a file needs a name');
  const ending = item!.caption?.match(/\.[a-z0-9]{1,8}$/i)?.[0];
  if (ending && !caption.toLowerCase().endsWith(ending.toLowerCase())) caption += ending;
  await db.prepare('UPDATE room_items SET caption = ? WHERE id = ?').bind(caption, itemId).run();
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

/** Every person's picks as they stand, for the Rooms tool. sent: it went with a Send my picks since it was picked. Never the "Open as client" person's. */
export const listRoomPicks = async (db: D1Like, roomId: number): Promise<{personId: number; name: string; number: number; sent: boolean}[]> =>
  (await db
    .prepare(
      `SELECT p.person_id, pe.name, i.number, EXISTS (
         SELECT 1 FROM room_notes n JOIN room_note_items ni ON ni.note_id = n.id
         WHERE n.author_person_id = p.person_id AND n.body LIKE 'Picks:%' AND ni.item_number = i.number AND n.created_at >= p.created_at) AS sent
       FROM room_picks p JOIN room_people pe ON pe.id = p.person_id JOIN room_items i ON i.id = p.item_id AND i.deleted = 0
       WHERE pe.room_id = ? AND pe.name <> ? ORDER BY pe.id, i.number`)
    .bind(roomId, PREVIEW_PERSON)
    .all<{person_id: number; name: string; number: number; sent: number}>()).results.map((r) => ({personId: r.person_id, name: r.name, number: r.number, sent: !!r.sent}));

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

/** How many notes, referrals and private messages one person has written since `since` (a flood limit; see clientRoutes). */
export async function recentWrites(db: D1Like, personId: number, since: string): Promise<number> {
  let n = 0;
  for (const sql of [
    'SELECT COUNT(*) AS c FROM room_notes WHERE author_person_id = ? AND created_at > ?',
    'SELECT COUNT(*) AS c FROM room_referrals WHERE person_id = ? AND created_at > ?',
    'SELECT COUNT(*) AS c FROM room_feedback WHERE person_id = ? AND created_at > ?',
  ]) n += (await db.prepare(sql).bind(personId, since).first<{c: number}>())?.c ?? 0;
  return n;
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

async function templateId(db: D1Like, name: string): Promise<number> {
  const t = await db.prepare('SELECT id FROM room_templates WHERE name = ?').bind(name).first<number>('id');
  if (t == null) fail(`unknown template: ${name}`);
  return t;
}
const jsonOf = <T>(text: string | null | undefined, fallback: T): T => {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
};
export async function putTemplateOrder(db: D1Like, name: string, json: string): Promise<void> {
  const id = await templateId(db, name);
  await db.prepare('UPDATE room_templates SET order_json = ? WHERE id = ?').bind(json === '' ? '' : validateBlocks(json), id).run();
}
export async function getTemplateSetups(db: D1Like, name: string): Promise<Setup[]> {
  const id = await templateId(db, name);
  return jsonOf(await db.prepare('SELECT setups_json FROM room_templates WHERE id = ?').bind(id).first<string>('setups_json'), []);
}
export async function putTemplateSetups(db: D1Like, name: string, setups: unknown): Promise<void> {
  const id = await templateId(db, name);
  let json: string;
  try {
    json = validateSetups(setups);
  } catch (e: any) {
    fail(String(e?.message || e));
  }
  await db.prepare('UPDATE room_templates SET setups_json = ? WHERE id = ?').bind(json!, id).run();
}
export async function getTemplateSuggestions(db: D1Like, name: string): Promise<Record<string, string[]>> {
  const id = await templateId(db, name);
  return jsonOf(await db.prepare('SELECT suggestions_json FROM room_templates WHERE id = ?').bind(id).first<string>('suggestions_json'), {});
}
export async function putTemplateSuggestions(db: D1Like, name: string, map: unknown): Promise<void> {
  const id = await templateId(db, name);
  let json: string;
  try {
    json = validateSuggestions(map);
  } catch (e: any) {
    fail(String(e?.message || e));
  }
  await db.prepare('UPDATE room_templates SET suggestions_json = ? WHERE id = ?').bind(json!, id).run();
}

export const getSetting = (db: D1Like, key: string) => db.prepare('SELECT value FROM room_settings WHERE key = ?').bind(key).first<string>('value');
export const putSetting = (db: D1Like, key: string, value: string) =>
  db.prepare('INSERT INTO room_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();

// ---- Updates (room decks) --------------------------------------------------
// One per check-in. Numbers only go up, like item numbers. A draft is Chris's
// alone; publishing shows it. Spec: docs/superpowers/specs/2026-12-08-room-decks-design.md

export type Update = Record<string, any> & {id: number; room_id: number; phase_id: number; number: number; status: 'draft' | 'published'};

async function updateInRoom(db: D1Like, updateId: number, roomId: number): Promise<void> {
  const u = await db.prepare('SELECT id FROM room_updates WHERE id = ? AND room_id = ?').bind(updateId, roomId).first();
  if (!u) fail('update is not in this room');
}

export async function createUpdate(db: D1Like, roomId: number, input: {phaseId?: number; dateLabel?: string; blocks?: unknown; hand?: unknown}, now: string): Promise<Update> {
  // A new update starts from the last one: its stage, its order, its look and its mood board (spec 2026-12-09).
  // Never its layout, words, Loom, sketches or questions.
  const prev = await db.prepare('SELECT * FROM room_updates WHERE room_id = ? ORDER BY number DESC LIMIT 1').bind(roomId).first<Update>();
  if (input.phaseId == null) {
    input = {...input, phaseId: prev?.phase_id ?? (await db.prepare('SELECT id FROM room_phases WHERE room_id = ? ORDER BY position LIMIT 1').bind(roomId).first<{id: number}>())?.id};
    if (input.phaseId == null) fail('this room has no stages');
  }
  // the update's running order: a setup's if given, else the room's own ("Use this layout for future updates"),
  // else the last update's, else the default for the room's status
  let blocksJson: string;
  const roomOrder = input.blocks === undefined ? parseBlocks((await getRoom(db, roomId))?.order_json) : null;
  if (input.blocks === undefined && !roomOrder && prev?.blocks_json) {
    blocksJson = prev.blocks_json;
  } else if (input.blocks !== undefined) {
    try {
      blocksJson = validateBlocks(JSON.stringify(input.blocks));
    } catch (e: any) {
      fail(String(e?.message || e));
    }
  } else {
    const room = await getRoom(db, roomId);
    const own = parseBlocks(room?.order_json);
    const status = room?.status === 'closed' ? 'closed' : room?.status === 'pitch' ? 'pitch' : 'active';
    blocksJson = JSON.stringify(own ?? defaultOrder(status));
  }
  // a deck has one update, so there is nothing to hold back from a next one: its pictures stay unnumbered
  if (!(await getRoom(db, roomId))?.deck) blocksJson = JSON.stringify(stripCoverTitle(parseBlocks(blocksJson!) ?? []));
  let hand: ReturnType<typeof cleanHand>;
  if (input.hand !== undefined) {
    try {
      hand = cleanHand(input.hand, JSON.parse(blocksJson!));
    } catch (e: any) {
      fail(String(e?.message || e));
    }
  }
  const phase = await db.prepare('SELECT id FROM room_phases WHERE id = ? AND room_id = ?').bind(input.phaseId, roomId).first();
  if (!phase) fail('phase is not in this room');
  // A new update's pictures are always laid out by Shuffle's one way (spec 2027-01-01). Written on the update, not made the
  // default, so an update already sent never changes. Its grid and the rest carry over.
  let own: Record<string, unknown> = {};
  try { own = JSON.parse(prev?.settings_json ?? '{}') ?? {}; } catch { /* unreadable: starts clean */ }
  const settings = JSON.stringify({...own, inside: 'mix'});
  const [ins] = await db.batch([
    db
      .prepare(
        `INSERT INTO room_updates (room_id, phase_id, number, date_label, created_at, blocks_json, settings_json, board_json)
         VALUES (?, ?, (SELECT next_update_number FROM rooms WHERE id = ?), ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(roomId, input.phaseId, roomId, input.dateLabel?.trim() || null, now, blocksJson!, settings, prev?.board_json ?? '[]'),
    db.prepare('UPDATE rooms SET next_update_number = next_update_number + 1 WHERE id = ?').bind(roomId),
  ]);
  const made = ins.results![0] as Update;
  if (!hand) return made;
  // the layout starts as the one the client already sees for an update with none, plus the hand pages
  const layout = {...layoutOf({number: made.number, layout: null}), hand};
  await db.prepare('UPDATE room_updates SET layout_json = ? WHERE id = ?').bind(JSON.stringify(layout), made.id).run();
  return {...made, layout_json: JSON.stringify(layout)};
}

export const getUpdate = (db: D1Like, updateId: number) => db.prepare('SELECT * FROM room_updates WHERE id = ?').bind(updateId).first<Update>();

export const listUpdates = async (db: D1Like, roomId: number, opts: {publishedOnly: boolean}) =>
  (await db
    .prepare(`SELECT * FROM room_updates WHERE room_id = ? ${opts.publishedOnly ? "AND status = 'published'" : ''} ORDER BY number`)
    .bind(roomId)
    .all<Update>()).results;

export const UPDATE_EDITABLE = ['phase_id', 'date_label', 'words', 'next', 'loom_item_id', 'quote_note_id', 'set_source', 'settings_json', 'layout_json', 'blocks_json', 'board_json'] as const;

export async function editUpdate(db: D1Like, updateId: number, patch: Partial<Record<(typeof UPDATE_EDITABLE)[number], any>>, now = new Date().toISOString()): Promise<void> {
  const u = await getUpdate(db, updateId);
  if (!u) fail('no such update');
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (!(UPDATE_EDITABLE as readonly string[]).includes(k)) fail(`not editable: ${k}`);
    out[k] = v;
  }
  const inRoom = async (table: string, id: unknown, extra = '') => {
    const row = await db.prepare(`SELECT id FROM ${table} WHERE id = ? AND room_id = ? ${extra}`).bind(id, u!.room_id).first();
    if (!row) fail(`${table.replace('room_', '').replace(/s$/, '')} is not in this room`);
  };
  if (out.phase_id != null) await inRoom('room_phases', out.phase_id);
  if (out.phase_id === null) fail('an update needs a phase');
  if (out.loom_item_id != null) await inRoom('room_items', out.loom_item_id, "AND kind = 'loom' AND deleted = 0");
  if (out.quote_note_id != null) await inRoom('room_notes', out.quote_note_id);
  if ('set_source' in out && !['items', 'board'].includes(out.set_source as string)) fail('set_source is items or board');
  if ('settings_json' in out) out.settings_json = validateDeck(String(out.settings_json), {partial: true});
  if ('layout_json' in out) out.layout_json = out.layout_json === '{}' ? '{}' : validateLayout(String(out.layout_json));
  if ('blocks_json' in out) out.blocks_json = out.blocks_json === '' ? '' : validateBlocks(String(out.blocks_json));
  if ('board_json' in out) out.board_json = await validateBoard(db, u.room_id, String(out.board_json));
  for (const k of ['date_label', 'words', 'next'] as const) if (k in out) out[k] = out[k] == null ? null : String(out[k]).trim() || null;
  const keys = Object.keys(out);
  if (!keys.length) return;
  await db
    .prepare(`UPDATE room_updates SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
    .bind(...keys.map((k) => out[k]), updateId)
    .run();
  // a sent update's new stage is the client's progress at once, if it is the latest one (syncProgress decides)
  if ('phase_id' in out && u.status === 'published') await syncProgress(db, u.room_id, now);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2026-12-04T15:00:00Z' -> 'Dec 4' (UTC date). */
export const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

export async function publishUpdate(db: D1Like, updateId: number, now: string): Promise<void> {
  const u = await getUpdate(db, updateId);
  if (!u) fail('no such update');
  await db
    .prepare(`UPDATE room_updates SET status = 'published', published_at = COALESCE(published_at, ?), date_label = COALESCE(date_label, ?) WHERE id = ?`)
    .bind(now, shortDate(now), updateId)
    .run();
  await syncProgress(db, u.room_id, now);
}

/**
 * Progress follows Send (spec 2026-12-09): the sent update with the highest number decides the current stage.
 * Earlier stages are done, later ones upcoming. Re-sending an older update changes nothing.
 */
export async function syncProgress(db: D1Like, roomId: number, now: string): Promise<void> {
  const latest = await db
    .prepare(`SELECT p.position FROM room_updates u JOIN room_phases p ON p.id = u.phase_id WHERE u.room_id = ? AND u.status = 'published' ORDER BY u.number DESC LIMIT 1`)
    .bind(roomId)
    .first<{position: number}>();
  if (!latest) return;
  const at = latest.position;
  await db.batch([
    db.prepare(`UPDATE room_phases SET status = 'done', started_at = COALESCE(started_at, ?), ended_at = COALESCE(ended_at, ?) WHERE room_id = ? AND position < ?`).bind(now, now, roomId, at),
    db.prepare(`UPDATE room_phases SET status = 'current', started_at = COALESCE(started_at, ?), ended_at = NULL WHERE room_id = ? AND position = ?`).bind(now, roomId, at),
    db.prepare(`UPDATE room_phases SET status = 'upcoming', started_at = NULL, ended_at = NULL WHERE room_id = ? AND position > ?`).bind(roomId, at),
  ]);
}

/** A draft's sketches in a new order: the same numbers, handed out again in that order. A sent update keeps its numbers. */
export async function reorderUpdateItems(db: D1Like, updateId: number, itemIds: number[]): Promise<void> {
  const u = await getUpdate(db, updateId);
  if (!u) fail('no such update');
  if (u.status === 'published') fail('a sent update keeps its numbers');
  const rows = (await db.prepare(`SELECT id, number FROM room_items WHERE update_id = ? AND kind = 'sketch' AND deleted = 0 ORDER BY number`).bind(updateId).all<{id: number; number: number}>()).results;
  const ids = new Set(rows.map((r) => r.id));
  if (itemIds.length !== rows.length || new Set(itemIds).size !== itemIds.length || !itemIds.every((i) => ids.has(i))) fail("the order must name each of this update's sketches once");
  const nums = rows.map((r) => r.number);
  if (!itemIds.length) return; // nothing to put in order
  // Through negative numbers first, so UNIQUE(room_id, number) never sees two items with one number. Two statements however many
  // sketches there are (D1 limits a call's statements and a statement's bound values): the ids and numbers are whole numbers
  // taken from the database rows above, so they go into the SQL as written.
  const list = itemIds.map((id) => Math.trunc(id)).join(',');
  const via = itemIds.map((id, k) => `WHEN ${Math.trunc(id)} THEN ${-1 - k}`).join(' ');
  const final = itemIds.map((id, k) => `WHEN ${Math.trunc(id)} THEN ${Math.trunc(nums[k])}`).join(' ');
  await db.batch([
    db.prepare(`UPDATE room_items SET number = CASE id ${via} END WHERE id IN (${list})`),
    db.prepare(`UPDATE room_items SET number = CASE id ${final} END WHERE id IN (${list})`),
  ]);
}

/** Chris records an answer that came by text, email or call; the room then shows the question answered. */
export async function recordAnswer(db: D1Like, noteId: number, answer: 'yes' | 'no' | null, now: string): Promise<void> {
  if (answer !== null && answer !== 'yes' && answer !== 'no') fail('answer is yes, no or null');
  const n = await db.prepare('SELECT is_question, answered_by_person_id FROM room_notes WHERE id = ?').bind(noteId).first<{is_question: number; answered_by_person_id: number | null}>();
  if (!n) fail('no such note');
  if (!n.is_question) fail('only a question takes an answer');
  // an answer the client gave in the room is theirs; this logs answers that came by text, email or call
  if (n.answered_by_person_id != null) fail('the client answered this themselves; it stays as they gave it');
  await db
    .prepare('UPDATE room_notes SET answer = ?, answered_by_person_id = NULL, answered_at = ? WHERE id = ?')
    .bind(answer, answer === null ? null : now, noteId)
    .run();
}

/** An update's mood board: ordered picks of Are.na pieces ({a}) and dropped images ({i}), up to 3 shown large. */
export async function validateBoard(db: D1Like, roomId: number, raw: string): Promise<string> {
  let v: unknown;
  try { v = JSON.parse(raw); } catch { fail('the mood board is not readable'); }
  if (!Array.isArray(v)) fail('the mood board must be a list');
  if (v.length > 500) fail('a mood board holds at most 500 pieces');
  const out: {a?: number; i?: number; big?: true}[] = [];
  const seen = new Set<string>();
  for (const e of v as any[]) {
    const isA = e && Number.isInteger(e.a) && e.i === undefined;
    const isI = e && Number.isInteger(e.i) && e.a === undefined;
    if (!isA && !isI) fail('each mood board piece is an Are.na piece or a dropped image');
    const key = isA ? `a${e.a}` : `i${e.i}`;
    if (seen.has(key)) fail('a piece is on the mood board twice');
    seen.add(key);
    out.push(isA ? {a: e.a, ...(e.big ? {big: true as const} : {})} : {i: e.i, ...(e.big ? {big: true as const} : {})});
  }
  if (out.filter((e) => e.big).length > 3) fail('three pieces at most can be shown large');
  for (const e of out) {
    const row = e.a != null
      ? await db.prepare('SELECT 1 AS ok FROM room_arena_blocks WHERE room_id = ? AND number = ?').bind(roomId, e.a).first()
      : await db.prepare(`SELECT 1 AS ok FROM room_items WHERE room_id = ? AND number = ? AND kind = 'image' AND deleted = 0`).bind(roomId, e.i).first();
    if (!row) fail(e.a != null ? `Are.na piece M${e.a} is not in this room` : `picture ${e.i} is not a mood-board picture of this room`);
  }
  return JSON.stringify(out);
}

async function setOwner(db: D1Like, table: 'room_items' | 'room_notes', id: number, updateId: number | null): Promise<void> {
  const row = await db.prepare(`SELECT room_id FROM ${table} WHERE id = ?`).bind(id).first();
  if (!row) fail('not found');
  if (updateId != null) await updateInRoom(db, updateId, row.room_id);
  await db.prepare(`UPDATE ${table} SET update_id = ? WHERE id = ?`).bind(updateId, id).run();
}
export const setItemUpdate = (db: D1Like, itemId: number, updateId: number | null) => setOwner(db, 'room_items', itemId, updateId);
export const setNoteUpdate = (db: D1Like, noteId: number, updateId: number | null) => setOwner(db, 'room_notes', noteId, updateId);

/**
 * Whether a change to this question's Yes / No may email Chris: once in 10 minutes (Chris, 2026-12-29), so tapping back
 * and forth does not fill his inbox. The room always shows the latest answer.
 */
export const ANSWER_MAIL_GAP_MS = 10 * 60 * 1000;
export async function takeAnswerMailSlot(db: D1Like, noteId: number, now: string): Promise<boolean> {
  const last = Number(await getSetting(db, `answer-mail:${noteId}`));
  if (last && Date.parse(now) - last < ANSWER_MAIL_GAP_MS) return false;
  await putSetting(db, `answer-mail:${noteId}`, String(Date.parse(now)));
  return true;
}

/**
 * A client answers a question Yes / No, or clears it (null) to change their mind.
 * Any un-revoked person of the note's room may answer; once Chris marks the
 * note addressed or confirmed it is locked.
 */
export async function answerQuestion(
  db: D1Like,
  noteId: number,
  personId: number,
  answer: 'yes' | 'no' | null,
  now: string,
): Promise<'ok' | 'not-a-question' | 'locked' | 'superseded'> {
  if (answer !== null && answer !== 'yes' && answer !== 'no') fail('answer is yes, no or null');
  const n = await db
    .prepare(
      `SELECT n.*, (SELECT id FROM room_notes s WHERE s.supersedes_id = n.id LIMIT 1) AS superseded_by
       FROM room_notes n JOIN room_people p ON p.room_id = n.room_id AND p.id = ? AND p.revoked = 0
       WHERE n.id = ?`,
    )
    .bind(personId, noteId)
    .first();
  if (!n || !n.is_question || n.kind !== 'decision') return 'not-a-question';
  if (n.superseded_by) return 'superseded';
  if (n.status !== 'open') return 'locked';
  await db
    .prepare(`UPDATE room_notes SET answer = ?, answered_by_person_id = ?, answered_at = ? WHERE id = ? AND status = 'open'`)
    .bind(answer, answer === null ? null : personId, answer === null ? null : now, noteId)
    .run();
  return 'ok';
}

// ---- Storage ---------------------------------------------------------------

/** Items taken out of a room whose files are still in R2. */
export const removedWithFiles = async (db: D1Like) =>
  (await db.prepare('SELECT id, original_key, client_key FROM room_items WHERE deleted = 1 AND (original_key IS NOT NULL OR client_key IS NOT NULL)').all<{id: number; original_key: string | null; client_key: string | null}>()).results;

export const filesCleared = (db: D1Like, id: number) =>
  db.prepare('UPDATE room_items SET original_key = NULL, client_key = NULL WHERE id = ? AND deleted = 1').bind(id).run();

/** Mood-board pictures (kind image) that no update, draft or sent, has on its board. */
export async function unusedPictures(db: D1Like): Promise<{id: number; original_key: string | null; client_key: string | null}[]> {
  const pics = (await db.prepare("SELECT id, room_id, number, original_key, client_key FROM room_items WHERE deleted = 0 AND kind = 'image'").all<{id: number; room_id: number; number: number; original_key: string | null; client_key: string | null}>()).results;
  const boards = (await db.prepare('SELECT room_id, board_json FROM room_updates').all<{room_id: number; board_json: string | null}>()).results;
  const usedBy = new Set<string>();
  for (const b of boards) {
    try {
      for (const e of JSON.parse(b.board_json || '[]')) if (e && e.i != null) usedBy.add(`${b.room_id}:${e.i}`);
    } catch { /* an unreadable board uses nothing */ }
  }
  return pics.filter((p) => !usedBy.has(`${p.room_id}:${p.number}`));
}
