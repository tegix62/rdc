/*
  THE CLIENT SIDE OF /for/<slug>.

  Every route starts with resolveVisitor (access.ts); nothing is served to
  anyone who isn't an invited, unrevoked person of this room. Files are
  looked up by the room's own item number and streamed from the private
  bucket - no path ever takes an R2 key - and only a final deliverable
  ('file') streams its original; everything else streams the watermarked
  client version.

  The page itself is the site's built, empty room shell (room-shell.astro),
  which draws the room from /room.json in the browser.
*/
import {resolveVisitor, effectiveStatus} from './access.ts';
import {listBoard, syncArena, type BucketLike} from './arena.ts';
import {notifyChris, sendLinkEmail, type NotifyEnv, type RoomEvent} from './notify.ts';
import {derivedToken, hashToken} from './tokens.ts';
import {MAX_PICK_NOTE} from './deckData.ts';
import * as S from './store.ts';
import {roomView} from './view.ts';
import {zipStored} from './zip.ts';

/*
  WHAT A CLIENT MAY SEE, IN ONE PLACE: items in a phase that has started
  (current or done), never in a pitch room, and no Looms once closed. Used
  by room.json, files/<n>, files.zip, picks and note item numbers alike, so
  work Chris pre-uploads into an upcoming phase - a handoff pack before the
  final invoice, say - stays his until he moves the phase on.
  An item attached to an update shows once that update is published, and
  only then (room decks): a draft is Chris's alone, files and picks included.
  The phase gate applies to items that belong to no update.
*/
export function visibleItems(items: S.Item[], phases: S.Phase[], status: S.RoomStatus, publishedUpdates: Set<number>, boardItems: Set<number> = new Set()): S.Item[] {
  if (status === 'off') return [];
  const started = new Set(phases.filter((p) => p.status === 'current' || p.status === 'done').map((p) => p.id));
  return items.filter((i) => {
    // A mood-board image belongs to no update: it shows only once a sent update picks it (spec 2026-12-09).
    if (i.kind === 'image' && i.update_id == null) return status !== 'closed' && boardItems.has(i.number);
    if (status === 'closed' && i.kind === 'loom') return false;
    // An update's own items follow its Send, whatever stage they were dropped under: a later update may sit at an
    // earlier stage, and a draft's stage may be lowered after its sketches went in (final review, 2026-12-09).
    if (i.update_id != null) return publishedUpdates.has(i.update_id);
    return started.has(i.phase_id);
  });
}

/**
 * The Are.na pieces a client may see: those the given (sent) updates' mood boards pick. An older update that
 * used the whole board as its sketch set (set_source 'board', no board of its own) still shows all of it.
 */
export function visibleBoard<T extends {number: number}>(board: T[], updates: S.Update[]): T[] {
  const picked = new Set<number>();
  let whole = false;
  for (const u of updates) {
    let picks: any[] = [];
    try { picks = JSON.parse((u as any).board_json || '[]'); } catch { /* an unreadable board picks nothing */ }
    if ((u as any).set_source === 'board' && !picks.length) whole = true;
    for (const e of picks) if (Number.isInteger(e?.a)) picked.add(e.a);
  }
  return whole ? board : board.filter((b) => picked.has(b.number));
}

/** The item numbers the given updates' mood boards pick. */
export function boardItemNumbers(updates: S.Update[]): Set<number> {
  const out = new Set<number>();
  for (const u of updates) {
    try {
      for (const e of JSON.parse((u as any).board_json || '[]')) if (Number.isInteger(e?.i)) out.add(e.i);
    } catch { /* an unreadable board picks nothing */ }
  }
  return out;
}

const publishedIds = (updates: S.Update[]) => new Set(updates.map((u) => u.id));

/** A note on a draft update is Chris's alone: a client can neither see nor act on it. */
async function noteOnDraft(db: S.D1Like, roomId: number, noteId: number): Promise<boolean> {
  const n = await db.prepare('SELECT update_id FROM room_notes WHERE id = ? AND room_id = ?').bind(noteId, roomId).first<{update_id: number | null}>();
  if (!n || n.update_id == null) return false;
  return (await S.getUpdate(db, n.update_id))?.status !== 'published';
}

const DEFAULT_MAX_ZIP = 100 * 1024 * 1024;

export interface ClientDeps {
  db: S.D1Like;
  bucket: BucketLike;
  fetch: typeof fetch;
  env: NotifyEnv & {ARENA_TOKEN?: string; ROOMS_MAX_ZIP_BYTES?: string; ROOMS_LINK_SECRET?: string};
  now: string;
  waitUntil: (p: Promise<unknown>) => void;
  /** The built, empty room page (src/pages/room-shell.astro); falls back to a bare page. */
  shell?: () => Promise<string | null>;
}

const MAX_TEXT = 4000;
const MAX_WRITES_PER_HOUR = 30;
const PRIVATE = {'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex'};
const text = (status: number, body: string) => new Response(body, {status, headers: {...PRIVATE, 'Content-Type': 'text/plain; charset=utf-8'}});
const json = (status: number, body: unknown) => Response.json(body, {status, headers: PRIVATE});
const DENIED = () => text(404, "This link isn't valid.");
const OFF = () => text(410, 'This room is closed.');
const PLACEHOLDER =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Room</title></head><body><p>The room page is missing from this deploy.</p></body></html>';

/*
  "EMAIL ME MY LINK". A client who opens the room somewhere new (another device, an in-app browser with its own
  cookies) has no cookie and sees this instead of a dead end. It is the same page for every valid-looking address,
  room or no room, and the answer never says whether the email matched, so it reveals nothing. The link goes only to
  the address Chris entered for that person, at most once an hour, three a day (S.takeLinkMailSlot). Needs ROOMS_LINK_SECRET (the link is the
  same every time) and the Resend settings; without them it quietly sends nothing.
*/
const SIGN_IN_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Your room link</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:#fff;color:#111}main{max-width:26rem;padding:2rem}h1{font-size:1.4rem;margin:0 0 .5rem}p{margin:.5rem 0 1rem}input{font:inherit;padding:.6rem;width:100%;box-sizing:border-box;border:1px solid #999;border-radius:4px}button{font:inherit;margin-top:.75rem;padding:.6rem 1rem;border:0;border-radius:4px;background:#111;color:#fff;cursor:pointer}</style></head>
<body><main><h1>This link didn't open the room.</h1><p>Type the email address Chris has for you and we'll send your link again.</p>
<form id="f"><input type="email" name="email" placeholder="you@company.com" autocomplete="email" required><button type="submit">Email me my link</button></form><p id="m" role="status"></p></main>
<script>document.getElementById('f').addEventListener('submit',function(e){e.preventDefault();var m=document.getElementById('m');fetch(location.pathname.replace(/\\/$/,'')+'/send-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:e.target.email.value})}).then(function(r){return r.json()}).then(function(j){m.textContent=j.message||'Something went wrong.'}).catch(function(){m.textContent='Something went wrong. Try again, or text Chris.'})})</script></body></html>`;
const SENT_MESSAGE = 'If that address is on this room, your link is on its way. Check your inbox (and spam).';

async function emailLink(deps: ClientDeps, slug: string, email: string): Promise<void> {
  const secret = deps.env.ROOMS_LINK_SECRET;
  if (!secret || !deps.env.RESEND_API_KEY) return;
  const room = await S.getRoomBySlug(deps.db, slug);
  if (!room || effectiveStatus(room, deps.now) === 'off') return;
  const person = await S.findPersonByEmail(deps.db, room.id, email);
  if (!person || !person.email) return;
  if (!(await S.takeLinkMailSlot(deps.db, person.id, deps.now))) return;
  await S.markLinkEmailed(deps.db, person.id, deps.now);
  // Their permanent link. A person made before the secret existed has a random one; this gives them the permanent one.
  const token = await derivedToken(secret, person.id, person.link_version);
  if (person.token_hash !== (await hashToken(token))) await S.relinkPerson(deps.db, person.id, {secret});
  await sendLinkEmail(deps, {email: person.email, name: person.name}, room.company, `https://rumeaudesign.co/for/${slug}?k=${token}`);
}

async function visibleFor(db: S.D1Like, room: S.Room, status: S.RoomStatus) {
  const updates = await S.listUpdates(db, room.id, {publishedOnly: true});
  return visibleItems(await S.listItems(db, room.id), await S.listPhases(db, room.id), status, publishedIds(updates), boardItemNumbers(updates));
}

/** Everything roomView needs for one viewer. Exported for scripts/test-rooms-view.mjs. */
export async function loadData(db: S.D1Like, room: S.Room, personId: number, status: S.RoomStatus) {
  const [phases, items, notes, board, picks, people, updates, template, reviewDefault, payDefault, paidAt] = await Promise.all([
    S.listPhases(db, room.id),
    S.listItems(db, room.id),
    S.listNotes(db, room.id),
    listBoard(db, room.id),
    S.listPicks(db, personId),
    S.listPeople(db, room.id),
    S.listUpdates(db, room.id, {publishedOnly: true}),
    room.template_id == null ? null : db.prepare('SELECT labels_json FROM room_templates WHERE id = ?').bind(room.template_id).first<{labels_json: string}>(),
    S.getSetting(db, 'review_url'),
    S.getSetting(db, 'pay_url'),
    S.getPaid(db, room),
  ]);
  const published = publishedIds(updates);
  const shown = visibleItems(items, phases, status, published, boardItemNumbers(updates));
  const shownNums = new Set(shown.map((i) => i.number));
  return {
    room,
    phases,
    items: shown,
    // A note on a draft update is Chris's alone until he publishes it.
    notes: notes.filter((n) => n.update_id == null || published.has(n.update_id)),
    board: visibleBoard(board, updates),
    picks: picks.filter((n) => shownNums.has(n)),
    people: people.map((p) => ({id: p.id, name: p.name})),
    viewerContractUrl: people.find((p) => p.id === personId && p.name !== S.PREVIEW_PERSON)?.contract_url ?? null,
    viewerContractSignedAt: people.find((p) => p.id === personId && p.name !== S.PREVIEW_PERSON)?.contract_signed_at ?? null,
    updates,
    template: template ?? null,
    reviewDefault,
    payDefault,
    paidAt,
  };
}

/**
 * What the Rooms tool previews: the room as a client will see it once the
 * given update is published (the update's own phase counts as started). No
 * viewer, so no picks. Admin only (adminRoutes.ts).
 */
export async function previewData(db: S.D1Like, room: S.Room, updateId: number, status: S.RoomStatus) {
  const [phases, items, notes, board, people, updates, template, reviewDefault, payDefault, paidAt] = await Promise.all([
    S.listPhases(db, room.id),
    S.listItems(db, room.id),
    S.listNotes(db, room.id),
    listBoard(db, room.id),
    S.listPeople(db, room.id),
    S.listUpdates(db, room.id, {publishedOnly: false}),
    room.template_id == null ? null : db.prepare('SELECT labels_json FROM room_templates WHERE id = ?').bind(room.template_id).first<{labels_json: string}>(),
    S.getSetting(db, 'review_url'),
    S.getSetting(db, 'pay_url'),
    S.getPaid(db, room),
  ]);
  // Whose contract it shows: the one still to sign, else one that is signed. Only that there is one: a contract link is its
  // own person's, so the preview gets this room's address in its place and never the link.
  const theirs = people.filter((p) => p.contract_url && !p.revoked && p.name !== S.PREVIEW_PERSON);
  const contract = theirs.find((p) => !p.contract_signed_at) ?? theirs[0];
  const draft = updates.find((u) => u.id === updateId);
  const shownUpdates = updates.filter((u) => u.status === 'published' || u.id === updateId);
  const published = new Set(shownUpdates.map((u) => u.id));
  // The room as it will be once this update is sent: progress follows the latest sent update (store.syncProgress).
  const latest = [...shownUpdates].sort((a, b) => b.number - a.number)[0];
  const at = latest ? phases.find((p) => p.id === latest.phase_id)?.position : undefined;
  const started = at == null ? phases : phases.map((p) => ({...p, status: (p.position < at ? 'done' : p.position === at ? 'current' : 'upcoming') as S.Phase['status']}));
  return {
    room,
    phases: started,
    items: visibleItems(items, started, status, published, boardItemNumbers(shownUpdates)),
    notes: notes.filter((n) => n.update_id == null || published.has(n.update_id)),
    board: visibleBoard(board, shownUpdates),
    picks: [] as number[],
    people: people.map((p) => ({id: p.id, name: p.name})),
    updates: shownUpdates,
    template: template ?? null,
    reviewDefault,
    payDefault,
    paidAt,
    viewerContractUrl: contract ? `https://rumeaudesign.co/for/${room.slug}` : null,
    viewerContractSignedAt: contract?.contract_signed_at ?? null,
  };
}

/*
  A download's name. Header values must be plain ASCII (Workers refuse
  anything else), but Chris's file names have dashes and accents
  ("Primary mark — positive.svg"): an ASCII stand-in for old browsers, the
  real name in filename* (RFC 6266) for everyone else.
*/
export function disposition(name: string): string {
  const clean = name.replace(/[\r\n"\\]/g, '');
  const ascii = clean.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim() || 'file';
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}

async function streamObject(bucket: BucketLike, key: string | null, filename?: string) {
  if (!key) return DENIED();
  const obj = await bucket.get(key);
  if (!obj) return DENIED();
  // Uploaded bytes are served from the site's own origin: never let a
  // browser sniff or run them (an SVG or HTML "sketch" could carry script).
  const headers: Record<string, string> = {
    ...PRIVATE,
    'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
  };
  if (filename) headers['Content-Disposition'] = disposition(filename);
  return new Response(obj.body, {headers});
}

async function readJson(request: Request): Promise<any> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

const longText = (v: unknown) => typeof v !== 'string' || !v.trim() || v.length > MAX_TEXT;

export async function handleClient(request: Request, deps: ClientDeps): Promise<Response> {
  const {db, bucket, now} = deps;
  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/for\/?/, '').split('/').filter(Boolean);
  const [slug, route, arg, ...rest] = parts;
  if (!slug || rest.length || !S.isValidSlug(slug)) return DENIED();

  if (request.method === 'POST' && route === 'send-link' && !arg) {
    const b = await readJson(request);
    const email = typeof b?.email === 'string' ? b.email.trim() : '';
    if (email.length > 5 && email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) deps.waitUntil(emailLink(deps, slug, email).catch(() => {}));
    return json(200, {message: SENT_MESSAGE}); // the same answer whatever happened
  }

  const visit = await resolveVisitor(request, db, slug, now);
  if (visit.kind === 'denied') {
    if (request.method === 'GET' && !route) return new Response(SIGN_IN_PAGE, {status: 404, headers: {...PRIVATE, 'Content-Type': 'text/html; charset=utf-8'}});
    return DENIED();
  }
  if (visit.kind === 'off') return OFF();
  if (visit.kind === 'enter') {
    if (route) return DENIED();
    return new Response(null, {status: 302, headers: {Location: visit.redirect, 'Set-Cookie': visit.setCookie, ...PRIVATE}});
  }
  const {room, person} = visit;
  const status = effectiveStatus(room, now);
  const notify = (ev: Omit<RoomEvent, 'company' | 'slug' | 'person'>) =>
    person.name !== S.PREVIEW_PERSON && deps.waitUntil(notifyChris(deps, {company: room.company, slug, person: person.name, ...ev}));

  if (request.method === 'GET') {
    if (!route) {
      // "Opened" is recorded when the page asks for room.json (below), not here: a mail scanner that fetches the link
      // gets this HTML but never runs the page, so it cannot report an open Chris did not get.
      if (status === 'active' && room.arena_channel && deps.env.ARENA_TOKEN) {
        deps.waitUntil(syncArena({db, bucket, fetch: deps.fetch, token: deps.env.ARENA_TOKEN, now}, room).catch(() => 'failed'));
      }
      const html = (await deps.shell?.().catch(() => null)) || PLACEHOLDER;
      return new Response(html, {headers: {...PRIVATE, 'Content-Type': 'text/html; charset=utf-8'}});
    }
    if (route === 'room.json' && !arg) {
      const current = (await S.listPhases(db, room.id)).find((p) => p.status === 'current');
      if (await S.recordRoomOpen(db, person.id, now)) notify({type: 'room-opened'});
      if (current && status === 'active' && (await S.recordPhaseOpen(db, person.id, current.id, now))) notify({type: 'phase-opened', phase: current.name});
    }
    if (route === 'room.json' && !arg) return json(200, {...roomView(await loadData(db, room, person.id, status), status), you: person.name});
    if (route === 'files.zip' && !arg) {
      if (status === 'pitch') return DENIED();
      const files = (await visibleFor(db, room, status)).filter((i) => i.kind === 'file');
      const max = Number(deps.env.ROOMS_MAX_ZIP_BYTES) || DEFAULT_MAX_ZIP;
      const entries = [];
      const used = new Set<string>();
      let total = 0;
      for (const f of files) {
        const obj = await bucket.get(f.original_key);
        if (!obj) continue;
        // Built in memory (Workers have ~128 MB). Finals are normally small
        // logo packs; anything bigger is downloaded file by file instead.
        total += Number((obj as any).size) || 0;
        if (total > max) return text(413, 'These files are too large to zip together - please download them one at a time.');
        const ext = (f.original_key.match(/\.[a-z0-9]+$/i) || [''])[0];
        let name = (f.caption || `file-${f.number}`).replace(/[\/\\:*?"<>|]/g, '-');
        if (ext && !name.toLowerCase().endsWith(ext.toLowerCase())) name += ext;
        while (used.has(name)) name = `${f.number}-${name}`;
        used.add(name);
        entries.push({name, bytes: new Uint8Array(await new Response(obj.body).arrayBuffer())});
      }
      return new Response(zipStored(entries), {
        headers: {...PRIVATE, 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${slug}-files.zip"`},
      });
    }
    if ((route === 'files' || route === 'arena') && arg && /^[1-9]\d{0,5}$/.test(arg)) {
      const n = Number(arg);
      if (route === 'arena') {
        if (status !== 'active') return DENIED();
        if (!visibleBoard([{number: n}], await S.listUpdates(db, room.id, {publishedOnly: true})).length) return DENIED();
        const b = await db
          .prepare('SELECT image_key FROM room_arena_blocks WHERE room_id = ? AND number = ? AND retired = 0')
          .bind(room.id, n)
          .first<string>('image_key');
        return streamObject(bucket, b);
      }
      const item = (await visibleFor(db, room, status)).find((i) => i.number === n);
      if (!item || item.kind === 'loom' || item.kind === 'portfolio' || item.kind === 'text') return DENIED();
      if (item.kind === 'file') return streamObject(bucket, item.original_key, item.caption || undefined);
      return streamObject(bucket, item.client_key);
    }
    return DENIED();
  }

  if (request.method !== 'POST' || arg) return DENIED();
  const allowed = status === 'active' || ((route === 'referral' || route === 'feedback') && status === 'closed');
  if (!['notes', 'picks', 'send-picks', 'confirm', 'answer', 'referral', 'feedback'].includes(route ?? '')) return DENIED();
  if (!allowed) return json(403, {error: 'This room is read-only.'});
  // "Open as client" is a look at the room, not a client: what is written or answered there must never reach the real client.
  // (Picks stay: they belong to the preview person alone and show Chris how picking feels.)
  if (person.name === S.PREVIEW_PERSON && route !== 'picks' && route !== 'send-picks') return json(403, {error: 'This is a preview: nothing written or answered here is saved.'});
  const body = await readJson(request);
  if (!body || typeof body !== 'object') return json(400, {error: 'Expected JSON.'});
  // A forwarded link must not be able to flood Chris's inbox: a person may write only so much per hour.
  if (['notes', 'referral', 'feedback', 'send-picks'].includes(route!) && (person.name !== S.PREVIEW_PERSON || route !== 'send-picks') && (await S.recentWrites(db, person.id, new Date(Date.parse(now) - 3600_000).toISOString())) >= MAX_WRITES_PER_HOUR) {
    return json(429, {error: "That's a lot of messages in a short while. Please wait a little, or text Chris."});
  }

  if (route === 'notes') {
    if (longText(body.body)) return json(400, {error: `A note is 1-${MAX_TEXT} characters.`});
    const visibleNums = new Set((await visibleFor(db, room, status)).map((i) => i.number));
    const nums = Array.isArray(body.itemNumbers) ? body.itemNumbers.filter((n: unknown) => visibleNums.has(n as number)).slice(0, 50) : [];
    const current = (await S.listPhases(db, room.id)).find((p) => p.status === 'current');
    const note = await S.addNote(db, room.id, {kind: 'note', source: 'page', body: body.body, authorPersonId: person.id, itemNumbers: nums, phaseId: current?.id}, now);
    notify({type: 'note', body: note.body, itemNumbers: note.itemNumbers});
    return json(200, {id: note.id});
  }
  if (route === 'picks') {
    const item = Number.isInteger(body.number) ? (await visibleFor(db, room, status)).find((i) => i.number === body.number) : null;
    if (!item) return json(404, {error: 'No such item.'});
    return json(200, {picked: await S.togglePick(db, person.id, item.id, now)});
  }
  if (route === 'send-picks') {
    // "Open as client" is a look: nothing is sent from it
    if (person.name === S.PREVIEW_PERSON) return json(200, {sent: []});
    const visibleNums = new Set((await visibleFor(db, room, status)).map((i) => i.number));
    // only what the tray showed: the client names the numbers, and each must be one of their own picks on a visible sketch
    const shown = Array.isArray(body.itemNumbers) ? new Set<unknown>(body.itemNumbers) : null;
    const nums = (await S.listPicks(db, person.id)).filter((n) => visibleNums.has(n) && (!shown || shown.has(n))).sort((a, b) => a - b);
    // kept as a note too: Chris has the record in What they said, and the hourly limit on writes covers a forwarded link pressing Send again and again
    const current = (await S.listPhases(db, room.id)).find((p) => p.status === 'current');
    // a note may ride along with any sketch, picked or not: "Picks: #9 (love the lettering), #14" and under it "Notes: #3 (too busy)"
    const said = body.notes && typeof body.notes === 'object' ? (body.notes as Record<string, unknown>) : {};
    const line = (n: number) => {
      const t = typeof said[n] === 'string' ? (said[n] as string).replace(/\s+/g, ' ').trim().slice(0, MAX_PICK_NOTE) : '';
      return t ? `#${n} (${t})` : `#${n}`;
    };
    const noted = [...visibleNums].filter((n) => !nums.includes(n) && line(n) !== `#${n}`).sort((a, b) => a - b).slice(0, 50);
    if (!nums.length && !noted.length) return json(400, {error: 'Pick a sketch first.'});
    const text = [nums.length ? `Picks: ${nums.map(line).join(', ')}` : '', noted.length ? `Notes: ${noted.map(line).join(', ')}` : ''].filter(Boolean).join('\n');
    // the numbers kept with it are the picks alone: that is how Rooms tells a sent pick from one still waiting
    await S.addNote(db, room.id, {kind: 'note', source: 'page', body: text, authorPersonId: person.id, itemNumbers: nums, phaseId: current?.id}, now);
    notify({type: nums.length ? 'picks' : 'note', body: text});
    return json(200, {sent: nums});
  }
  if (route === 'confirm') {
    if (!Number.isInteger(body.noteId)) return json(400, {error: 'noteId required.'});
    if (await noteOnDraft(db, room.id, body.noteId)) return json(404, {error: 'Nothing to confirm.'});
    const r = await S.confirmNote(db, body.noteId, person.id, now);
    if (r === 'not-confirmable') return json(404, {error: 'Nothing to confirm.'});
    if (r !== 'ok') return json(409, {error: r === 'already' ? 'Already confirmed.' : 'This decision has a newer version.'});
    const n = (await S.listNotes(db, room.id)).find((x) => x.id === body.noteId);
    notify({type: 'confirmed', body: n?.body});
    return json(200, {ok: true});
  }
  if (route === 'answer') {
    if (!Number.isInteger(body.noteId)) return json(400, {error: 'noteId required.'});
    if (body.answer !== 'yes' && body.answer !== 'no' && body.answer !== null) return json(400, {error: 'answer is yes, no or null.'});
    if (await noteOnDraft(db, room.id, body.noteId)) return json(404, {error: 'Nothing to answer.'});
    const n = (await S.listNotes(db, room.id)).find((x) => x.id === body.noteId);
    const r = await S.answerQuestion(db, body.noteId, person.id, body.answer, now);
    if (r === 'not-a-question') return json(404, {error: 'Nothing to answer.'});
    if (r !== 'ok') return json(409, {error: r === 'locked' ? 'This question is settled.' : 'This question has a newer version.'});
    // Every answer and every change reaches Chris, a taken-back answer included (spec section 2).
    notify({type: 'answered', body: n?.body, answer: body.answer ?? undefined});
    return json(200, {ok: true});
  }
  if (route === 'referral') {
    if (longText(body.name) || longText(body.contact)) return json(400, {error: 'Name and how to reach them, please.'});
    await S.addReferral(db, room.id, person.id, {name: body.name, contact: body.contact}, now);
    notify({type: 'referral', body: `${body.name.trim()} - ${body.contact.trim()}`});
    return json(200, {ok: true});
  }
  // feedback
  if (longText(body.body)) return json(400, {error: `1-${MAX_TEXT} characters.`});
  await S.addFeedback(db, room.id, person.id, body.body, now);
  notify({type: 'feedback', body: body.body.trim()});
  return json(200, {ok: true});
}
