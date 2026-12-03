# Client rooms, stage 1 (data, access, server) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Everything behind `/for/<company>` that has no look: the D1 tables, personal-link access, the client and admin endpoints, private file serving from R2, Are.na sync with stable numbers, and email to Chris — tested end to end with no UI.

**Architecture:** Logic lives in plain TypeScript under `src/lib/rooms/`, taking its dependencies (a D1-shaped `db`, an R2-shaped `bucket`, `fetch`, `now`) as arguments, the way `src/lib/imageProxy.ts` does. Two thin Pages Functions route to it: `functions/for/[[path]].ts` (clients) and `functions/api/rooms-admin/[[path]].ts` (Chris, behind Cloudflare Access). Rooms share the existing `DB` binding (database `rdc-enquiries`) and add one private R2 bucket, `ROOMS_BUCKET`.

**Tech Stack:** Cloudflare Pages Functions, D1, R2, Resend, Are.na API; tests are `node scripts/test-*.mjs` with Node 22 (`.ts` imported directly, `node:sqlite` standing in for D1, esbuild for Function round trips, as in `scripts/test-contact-function.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-03-client-rooms-design.md`

**Out of this plan (stage 2, after Chris's mockup round):** the room page's HTML/CSS, the Studio Rooms tool UI, watermark rendering at upload (browser canvas), pitch-room rendering of Sanity projects. Stage 1's `GET /for/<slug>` returns a plain unstyled placeholder plus a JSON endpoint stage 2 renders from. **Do not design anything.**

## Global Constraints

- Statuses: room `pitch | active | closed | off`; phase `upcoming | current | done`; note status `open | addressed | confirmed`; note kind `note | decision | change_request`; note source `page | text | email | call`; item kind `sketch | image | loom | file | portfolio | text`.
- No room content in the static build: nothing under `src/pages/for/`.
- No private data in Sanity or in `VIDEO_BUCKET`. Room files live only in `ROOMS_BUCKET`, served only through `functions/for/`.
- The sign-in cookie exists only on `/for/<slug>`: `HttpOnly; Secure; SameSite=Lax; Path=/for/<slug>; Max-Age=15552000` (180 days). No other cookie, no tracking beyond first-open timestamps.
- Item numbers are per room, assigned at creation, never changed or reused (deleted numbers stay retired). Same for Are.na block numbers.
- Clients never receive an original, except items of kind `file` (final deliverables).
- Exactly one `current` phase in an `active` room.
- An expired room (`expires_at` passed) behaves as `off`.
- A confirmed note is locked; changing it means a new note with `supersedes_id`, the old one stays visible, marked superseded.
- Admin endpoints accept only requests carrying a valid Cloudflare Access JWT (`Cf-Access-Jwt-Assertion`), never a shared secret bundled in Studio.
- Email failures never fail the request (same rule as `functions/api/contact.ts`).
- SQL values are always bound, never interpolated.
- Every new test is added to `.github/workflows/build-check.yml` with a comment saying what it proves, in the file's existing style.

## Review Focus

1. **Revoked person, cookie still in browser** → next request is refused at once (404), no grace period. Test in Task 5.
2. **Cookie or token from room A used on room B** → 404; access is checked against the room in the URL, not just token existence. Test in Task 5.
3. **Asking for a sketch's original** (by item id, by guessing an R2 key, or an item id from another room) → only the client version of an item in this room is ever streamed; `file` items stream the original. Test in Task 8.
4. **Delete item 7, then upload** → the new item is 8 (or higher), never 7. Test in Task 3.
5. **Are.na down, token revoked, or channel renamed** → room still returns the last good board; a room that never synced returns an empty board plus the channel URL. Test in Task 6.

---

### Task 1: Schema and a real-SQL stand-in for D1

**Files:**
- Create: `db/rooms.sql`
- Create: `scripts/lib/fake-d1.mjs`
- Test: `scripts/test-rooms-schema.mjs`

**Interfaces:**
- Produces: `fakeD1(): D1Like` — `prepare(sql).bind(...v).first() | .all() | .run()` and `batch(stmts)` (runs in one transaction), over `node:sqlite` in memory with `db/rooms.sql` applied. `.all()` returns `{results}`; `.run()` returns `{meta: {changes, last_row_id}}`. Used by every later test.
- Produces: tables below (exact names are the contract for Tasks 2–9).

- [ ] **Step 1: Write the failing test** — `test-rooms-schema.mjs` applies `db/rooms.sql` twice (must be idempotent: `CREATE TABLE IF NOT EXISTS`), then asserts:
  - inserting a room with `status='archived'` throws (CHECK);
  - two items in one room with the same `number` throw (UNIQUE `(room_id, number)`);
  - two people with the same `token_hash` throw;
  - `INSERT ... RETURNING id` works through the fake.
- [ ] **Step 2: Run** `node scripts/test-rooms-schema.mjs` — Expected: FAIL (no `db/rooms.sql`).
- [ ] **Step 3: Write `db/rooms.sql`** — header comment in the style of `db/schema.sql` (why D1, apply with `npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms.sql`). Tables (TEXT ISO timestamps, INTEGER 0/1 booleans):
  - `room_templates(id PK, name UNIQUE, phases_json)`; seed with `INSERT OR IGNORE`: `Brand identity` = `["Moodboard & discovery","Rough sketches","Directions","Preliminary","Refinement","Vector","Handoff"]`, `Video` = `["Moodboard & discovery","Handoff"]` (placeholder until Chris names them).
  - `rooms(id PK, slug UNIQUE, company, status CHECK, template_id, intro, arena_channel, arena_public, arena_refreshed_at, arena_next_number DEFAULT 1, review_url, ask_visible DEFAULT 0, scope_deliverables, scope_revisions, scope_process_line, pitch_refs_json DEFAULT '[]', next_number DEFAULT 1, expires_at, created_at, closed_at)`.
  - `room_people(id PK, room_id, name, email, token_hash UNIQUE, revoked DEFAULT 0, first_opened_at, created_at)`.
  - `room_phases(id PK, room_id, name, position, status CHECK, started_at, ended_at)`.
  - `room_items(id PK, room_id, phase_id, kind CHECK, number, original_key, client_key, url, caption, deleted DEFAULT 0, created_at, UNIQUE(room_id, number))`.
  - `room_notes(id PK, room_id, phase_id, kind CHECK, source CHECK, author_person_id NULL = Chris, body, status CHECK DEFAULT 'open', scope_note, supersedes_id, confirmed_by_person_id, confirmed_at, created_at)` and `room_note_items(note_id, item_number, PK both)`.
  - `room_picks(person_id, item_id, created_at, PK both)`; `room_phase_views(person_id, phase_id, first_opened_at, PK both)`.
  - `room_arena_blocks(room_id, block_id, number, title, image_key, source_url, anchor DEFAULT 0, retired DEFAULT 0, first_seen_at, PK(room_id, block_id), UNIQUE(room_id, number))`.
  - `room_referrals(id PK, room_id, person_id, name, contact, created_at)`; `room_feedback(id PK, room_id, person_id, body, created_at)`.
  - `room_settings(key PK, value)` — `disclaimer` seeded with the spec's text verbatim: `Internal deliverable. Property of Rumeau Design Co. For internal process review only; not a final deliverable.`
- [ ] **Step 4: Write `scripts/lib/fake-d1.mjs`** — `DatabaseSync(':memory:')`, applies the SQL file, suppresses the ExperimentalWarning.
- [ ] **Step 5: Run** the test — Expected: all `ok`, exit 0.
- [ ] **Step 6: Add to CI and commit** — step in `build-check.yml`; `git commit -m "rooms: D1 schema and node:sqlite stand-in"`.

### Task 2: Rooms, templates, people, phases

**Files:**
- Create: `src/lib/rooms/store.ts`, `src/lib/rooms/tokens.ts`
- Test: `scripts/test-rooms-store.mjs`

**Interfaces:**
- Consumes: `fakeD1()`.
- Produces (`store.ts`, each takes `db` first, `now: string` where it writes a time):
  - `createRoom(db, {slug, company, templateName, status?: 'pitch'|'active'}, now): Promise<Room>` — copies the template's phases; if `active`, phase 1 is `current`, rest `upcoming`; if `pitch`, all `upcoming`.
  - `getRoomBySlug(db, slug): Promise<Room|null>`; `updateRoom(db, id, patch: Partial<RoomEditable>): Promise<void>`; `setRoomStatus(db, id, status, now)` (sets `closed_at` on `closed`; `pitch → active` makes phase 1 `current` if none is).
  - `addPerson(db, roomId, {name, email}, now): Promise<{person: Person, token: string}>` — token returned once, only its hash stored.
  - `revokePerson(db, personId)`; `listPeople(db, roomId)`.
  - `listPhases(db, roomId)`; `addPhase(db, roomId, name)`; `renamePhase`; `reorderPhases(db, roomId, ids: number[])`; `setCurrentPhase(db, roomId, phaseId, now)` — previous current becomes `done` with `ended_at`; phases before it that are `upcoming` stay `upcoming`.
  - `isValidSlug(s): boolean` — `^[a-z0-9]+(-[a-z0-9]+)*$`, 2–60 chars.
- Produces (`tokens.ts`): `newToken(): string` (32 random bytes, base64url), `hashToken(t): Promise<string>` (SHA-256 hex, Web Crypto).

- [ ] **Step 1: Write failing tests:** `createRoom active seeds 7 Brand identity phases with exactly one current`; `pitch room has no current phase`; `pitch → active makes phase 1 current`; `slug "Halfmoon Coffee" rejected, "halfmoon-coffee" accepted`; `addPerson stores hash not token` (row's `token_hash !== token`, `=== await hashToken(token)`); `setCurrentPhase leaves exactly one current and marks the old one done`; `duplicate slug rejected`.
- [ ] **Step 2: Run** `node scripts/test-rooms-store.mjs` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the signatures above. `setCurrentPhase` uses `db.batch` so the one-current rule holds atomically.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: CI + commit** — `rooms: rooms, people, phases`.

### Task 3: Items and numbering

**Files:**
- Modify: `src/lib/rooms/store.ts`
- Test: `scripts/test-rooms-items.mjs`

**Interfaces:**
- Produces: `addItem(db, roomId, {phaseId, kind, originalKey?, clientKey?, url?, caption?}, now): Promise<Item>` (assigns `number` from `rooms.next_number` and increments it in one `batch`); `deleteItem(db, itemId)` (sets `deleted=1`, keeps the number); `replaceClientKey(db, itemId, clientKey)` (for bulk watermark regeneration); `listItems(db, roomId): Promise<Item[]>` (excludes deleted).

- [ ] **Step 1: Write failing tests:** `numbers run 1,2,3 across phases`; **`delete 2 then add → 4, never 2`** (Review Focus 4); `numbers are per room` (room B starts at 1); `kind "pdf" rejected`; `sketch without clientKey rejected` (sketch/image need both keys; `file` needs `originalKey`; `loom`/`portfolio` need `url`).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: CI + commit** — `rooms: items with numbers that never move`.

### Task 4: Notes ledger, scope, picks, views, referrals

**Files:**
- Modify: `src/lib/rooms/store.ts`
- Test: `scripts/test-rooms-notes.mjs`

**Interfaces:**
- Produces:
  - `addNote(db, roomId, {kind, source, body, phaseId?, authorPersonId?, itemNumbers?: number[]}, now): Promise<Note>` — clients (`authorPersonId` set) may only add `kind:'note'` with `source:'page'`.
  - `confirmNote(db, noteId, personId, now): Promise<'ok'|'not-confirmable'|'already'|'superseded'>` — only Chris-authored `decision`/`change_request` notes in the person's own room.
  - `supersedeNote(db, noteId, {body, scopeNote?}, now): Promise<Note>` — new note, same kind, `supersedes_id = noteId`; old stays.
  - `markOutsideScope(db, noteId, scopeNote)` — kind → `change_request`, status → `open`; refused on confirmed notes.
  - `setNoteStatus(db, noteId, 'open'|'addressed')` — refused on confirmed notes.
  - `listNotes(db, roomId): Promise<Note[]>` — each with `itemNumbers`, `supersededBy: number|null`.
  - `togglePick(db, personId, itemId, now): Promise<boolean>`; `recordRoomOpen(db, personId, now): Promise<boolean>` and `recordPhaseOpen(db, personId, phaseId, now): Promise<boolean>` — `true` only the first time (drives email).
  - `addReferral(db, roomId, personId, {name, contact}, now)`; `addFeedback(db, roomId, personId, body, now)`.

- [ ] **Step 1: Write failing tests:** `client confirms Chris's decision → status confirmed, who/when recorded`; `confirming twice → "already"`; `confirming a superseded note → "superseded"`; `client cannot confirm a plain note`; `person from room B cannot confirm room A's note → "not-confirmable"`; `supersede keeps the old note with its confirmation and links both ways`; `markOutsideScope on confirmed note refused`; `recordPhaseOpen true then false`; `client addNote with kind decision refused`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: CI + commit** — `rooms: notes ledger, scope, picks, views`.

### Task 5: Personal-link access

**Files:**
- Create: `src/lib/rooms/access.ts`
- Test: `scripts/test-rooms-access.mjs`

**Interfaces:**
- Consumes: `getRoomBySlug`, `hashToken`, `room_people`.
- Produces: `resolveVisitor(request: Request, db, slug: string, now: string): Promise<Visit>` where
  `Visit = {kind:'enter', redirect: string, setCookie: string} | {kind:'ok', room: Room, person: Person} | {kind:'off'} | {kind:'denied'}`;
  `effectiveStatus(room, now): RoomStatus` (expired → `off`); `cookieName(slug) = 'room_' + slug`.
  Rules: `?k=` valid → `enter` (redirect to `/for/<slug>` without the query, cookie per Global Constraints); cookie valid → `ok`; valid person but room `off`/expired → `off`; anything else (unknown slug, bad token, revoked, other room's token) → `denied`.

- [ ] **Step 1: Write failing tests:** `valid ?k= → enter, Set-Cookie has HttpOnly; Secure; SameSite=Lax; Path=/for/halfmoon-coffee; Max-Age=15552000, redirect has no k`; `valid cookie → ok`; **`revoked person with cookie → denied`** (Review Focus 1); **`room A token on room B → denied`, both as ?k= and as a cookie named for B** (Review Focus 2); `unknown slug → denied` (same shape as bad token, so existence isn't revealed); `expires_at yesterday → off`; `status off → off`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: CI + commit** — `rooms: personal links and cookies`.

### Task 6: Are.na sync with stable numbers and a rainy-day copy

**Files:**
- Create: `src/lib/rooms/arena.ts`
- Test: `scripts/test-rooms-arena.mjs`

**Interfaces:**
- Produces:
  - `channelSlug(url: string): string|null` — from `https://www.are.na/<user>/<channel>` or a bare slug.
  - `syncArena(deps: {db, bucket, fetch, token, now}, room: Room): Promise<'synced'|'failed'|'skipped'>` — reads `GET https://api.are.na/v2/channels/<slug>/contents?per=100` (follow `page` until done) with `Authorization: Bearer <token>`; sorts image blocks by `connected_at` ascending; unseen `block_id`s get `arena_next_number` (incrementing); blocks gone from the channel get `retired=1`, number kept; downloads each new block's `image.display.url` into `ROOMS_BUCKET` at `arena/<roomId>/<blockId>`; sets `arena_public` from the channel's `status === 'public'` (request `GET /v2/channels/<slug>`); stamps `arena_refreshed_at`. Any HTTP error → `'failed'`, table untouched. `'skipped'` when refreshed under 10 minutes ago.
  - `listBoard(db, roomId): Promise<BoardBlock[]>` — non-retired, anchors first (in number order), then the rest by number.
  - `setAnchors(db, roomId, blockIds: string[])` — at most 3.
- Verify the Are.na endpoint and field names against current Are.na API docs before implementing; if v2 is retired, use the current version and update this task's names in the code comment.

- [ ] **Step 1: Write failing tests** (scripted `fetch` as in `test-contact-function.mjs`, an in-memory bucket `{put, get}`): `first sync numbers blocks 1..n by connected_at`; `second sync with one new block gives it n+1 and leaves others`; `block removed → retired, number not reused when another is added`; **`API 500 after a good sync → 'failed' and listBoard still returns the old board`** (Review Focus 5); **`never-synced room with API 401 → empty board`**; `fourth anchor refused`; `anchors listed first`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: CI + commit** — `rooms: Are.na board with numbers that stay put`.

### Task 7: Email to Chris

**Files:**
- Create: `src/lib/rooms/notify.ts`
- Test: `scripts/test-rooms-notify.mjs`

**Interfaces:**
- Produces: `notifyChris(deps: {fetch, env: {RESEND_API_KEY, CONTACT_NOTIFY_EMAIL, CONTACT_FROM_EMAIL?}}, event: RoomEvent): Promise<void>` — never throws.
  `RoomEvent = {type:'room-opened'|'phase-opened'|'note'|'confirmed'|'referral'|'feedback', company, slug, person: string, phase?: string, body?: string, itemNumbers?: number[]}`.
  Subjects (exact): `Halfmoon Coffee: Jordan opened the room` / `…: Jordan opened Rough sketches` / `…: new note from Jordan` / `…: Jordan confirmed a decision` / `…: referral from Jordan` / `…: private feedback from Jordan`. Body is plain text: the note or referral text, item numbers as `#3, #14`, and the room link `https://rumeaudesign.co/for/<slug>` (no token).
  From address: reuse `contact.ts`'s rule (`CONTACT_FROM_EMAIL` or Resend's onboarding address).

- [ ] **Step 1: Write failing tests:** `sends one POST to api.resend.com with the exact subject`; `body lists #3, #14`; `link contains no "?k="`; `Resend 500 → resolves, no throw`; `missing RESEND_API_KEY → no fetch, no throw`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: CI + commit** — `rooms: email Chris on client activity`.

### Task 8: Client endpoints

**Files:**
- Create: `src/lib/rooms/view.ts`, `src/lib/rooms/clientRoutes.ts`, `functions/for/[[path]].ts`
- Test: `scripts/test-rooms-client.mjs` (esbuild round trip of the Function, `fakeD1`, in-memory bucket, scripted `fetch`)

**Interfaces:**
- Consumes: Tasks 2–7.
- Produces:
  - `roomView(data, status, personId): RoomView` (`view.ts`) — JSON stage 2 renders. By status:
    - `pitch`: `{status, company, intro, pitchRefs}`.
    - `active`: plus `currentPhase`, `earlierPhases` (reverse order), `items` per phase as `{number, kind, caption, src}` (`src` = `/for/<slug>/files/<number>`, or `url` for loom/portfolio), `notes` (ledger, with superseded links), `scope {deliverables, revisions, processLine}`, `board {blocks: [{number, title, anchor, src: '/for/<slug>/arena/<number>'}], channelUrl, embed: boolean}` (`embed` only when `arena_public`), `picks` (this person's item numbers), `ask` (`{reviewUrl}` when `ask_visible`), `canWrite: true`.
    - `closed`: as `active` minus loom items, `board`, and `canWrite:false`; notes read-only; `files` (kind `file` items) included; `ask` kept if visible.
    - Never includes R2 keys, other people's emails, or tokens.
  - `handleClient(request, deps: {db, bucket, fetch, env, now, waitUntil}): Promise<Response>` routes:
    - `GET /for/:slug` — `enter` → 302 + cookie; `ok` → placeholder HTML (`<!doctype html><title>Room</title><p>Room page coming in stage 2.</p>`, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`); records room open + current phase open, emails on first (via `waitUntil`); kicks `syncArena` via `waitUntil`; `off` → 410 plain `This room is closed.`; `denied` → 404 plain `This link isn't valid.`
    - `GET /for/:slug/room.json` → `roomView` (same auth, `no-store`).
    - `GET /for/:slug/files/:number` → streams `client_key` (or `original_key` for `file`) from `bucket`; 404 for deleted, other-room or unknown numbers.
    - `GET /for/:slug/files.zip` → all non-deleted `file` items as one zip (stored, no compression; built on request — finals are small), filenames from captions or R2 key extension, `Content-Disposition: attachment; filename="<slug>-files.zip"`. Write a minimal stored-zip writer in `src/lib/rooms/zip.ts` (`zipStored(entries: {name, bytes: Uint8Array}[]): Uint8Array`) rather than add a dependency.
    - `GET /for/:slug/arena/:number` → streams the cached block image.
    - `POST /for/:slug/notes` `{body, itemNumbers?}`, `/picks` `{number}`, `/confirm` `{noteId}`, `/referral` `{name, contact}`, `/feedback` `{body}` — JSON in/out; 403 unless effective status is `active` (`referral`/`feedback` also allowed when `closed`); body length caps 4000 chars; each emails Chris.
  - `functions/for/[[path]].ts` — wires `env.DB`, `env.ROOMS_BUCKET`, `fetch`, `new Date().toISOString()`, `waitUntil` into `handleClient`.

- [ ] **Step 1: Write failing tests:** full flow `?k= → 302 → cookie → room.json lists current phase items numbered`; **`files/<n> for a sketch returns the client bytes, never the original`; `files/<n> for a file item returns the original`; `files/<n> of room B's item via room A → 404`; `no path accepts an R2 key`** (Review Focus 3); `room.json has no "key" fields and no emails`; `closed room: no board, no loom items, canWrite false, POST /notes → 403, POST /referral → 200`; `off → 410`; `first GET emails "opened the room", second GET does not`; `confirm via POST → email "confirmed a decision"`; `note over 4000 chars → 400`; `placeholder HTML has X-Robots-Tag: noindex and Cache-Control no-store`; `files.zip unzips (via node:zlib-free check of the local file headers and central directory) to exactly the file items' bytes`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS. Also run `node scripts/test-pixel-geofence.mjs` (the middleware also sees `/for/*` HTML) — Expected: PASS.
- [ ] **Step 5: CI + commit** — `rooms: client endpoints behind personal links`.

### Task 9: Admin endpoints behind Cloudflare Access

**Files:**
- Create: `src/lib/rooms/adminAuth.ts`, `src/lib/rooms/adminRoutes.ts`, `functions/api/rooms-admin/[[path]].ts`
- Create: `docs/rooms-setup.md`
- Test: `scripts/test-rooms-admin.mjs`

**Interfaces:**
- Produces:
  - `verifyAccess(request, deps: {fetch, teamDomain, aud, now}): Promise<{email: string}|null>` — verifies `Cf-Access-Jwt-Assertion` (RS256) against `https://<teamDomain>/cdn-cgi/access/certs`, checks `aud` includes `ACCESS_AUD`, `exp` in the future. Certs cached in module scope for 1 hour.
  - `handleAdmin(request, deps: {db, bucket, fetch, env, now}): Promise<Response>` — every route 401 without a verified Access identity. CORS: `Access-Control-Allow-Origin` only for `https://rumeau-design-co.sanity.studio` and `http://localhost:3333`, with `Access-Control-Allow-Credentials: true`. Routes (JSON unless noted), each a thin call into `store.ts`/`arena.ts`:
    - `GET /api/rooms-admin/rooms` (with per-room round count = number of phases `done` or `current`, for Chris only), `POST /rooms`, `GET|PATCH /rooms/:id`, `POST /rooms/:id/status`.
    - `POST /rooms/:id/people` → `{person, link: 'https://rumeaudesign.co/for/<slug>?k=<token>'}` (only time the link is shown), `POST /people/:id/revoke`.
    - `POST /rooms/:id/phases`, `PATCH /phases/:id`, `POST /rooms/:id/phases/order`, `POST /rooms/:id/phases/:phaseId/current`.
    - `POST /rooms/:id/items` — multipart: `kind, phaseId, caption?, url?`, files `original` and `client` (as required per kind in Task 3); R2 keys `rooms/<roomId>/o/<uuid>.<ext>` and `rooms/<roomId>/c/<uuid>.<ext>`; content type kept. `DELETE /items/:id`, `PUT /items/:id/client` (multipart `client`, for regeneration), `GET /items/:id/original` (streams the original to Chris).
    - `GET|POST /rooms/:id/notes`, `POST /notes/:id/supersede`, `POST /notes/:id/scope`, `POST /notes/:id/status`.
    - `POST /rooms/:id/arena/refresh` (forces sync), `POST /rooms/:id/arena/anchors`.
    - `GET|POST /templates`, `GET|PUT /settings/:key`.
    - `GET /rooms/:id/referrals`, `GET /rooms/:id/feedback`.
  - `docs/rooms-setup.md` — dashboard steps for Chris, numbered: create R2 bucket `rdc-rooms` with public access **off**; bind it as `ROOMS_BUCKET`; apply `db/rooms.sql`; add secret `ARENA_TOKEN`; create a Cloudflare Access application for `rumeaudesign.co/api/rooms-admin/*` allowing only Chris's email, with CORS allowing the Studio origin and credentials, cookie `SameSite=None`; set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`. Plain language, like `docs/contact-form-setup.md`.

- [ ] **Step 1: Write failing tests** (generate an RS256 key pair with Web Crypto, serve its JWK from a scripted `fetch`): `no JWT → 401`; `JWT signed by another key → 401`; `wrong aud → 401`; `expired → 401`; `valid → create room, add person returns a link with ?k=`; `upload sketch multipart → both objects in bucket, item number 1`; `CORS header only for the Studio origin`; `GET /rooms includes round count`; `admin responses never set a cookie`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**, then write `docs/rooms-setup.md`.
- [ ] **Step 4: Run** — PASS. Then `npm run build` — Expected: success, and `ls dist/for` → no such directory.
- [ ] **Step 5: CI + commit** — `rooms: admin endpoints behind Cloudflare Access; setup doc`.

---

## After stage 1

Hand Chris `docs/rooms-setup.md` for the dashboard steps (only he can do them). Then the mockup round from the spec's Order of work, then a stage 2 plan for the room page, the Studio tool, watermarking at upload and pitch rendering.
