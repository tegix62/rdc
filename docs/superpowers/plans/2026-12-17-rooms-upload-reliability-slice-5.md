# Rooms upload reliability, backend and engine (slice 5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make uploading a phone batch safe to interrupt and retry: reserved numbers, a per-file idempotency key, sketches that exist in the room before their original has arrived, and a pure upload engine that uses them. No visible screen changes in this slice.

**Architecture:** D1 gets `room_items.upload_key`, `room_items.original_saved` and a `room_number_holds` table. `store.ts` gains `reserveNumbers`, `addItem` accepts a held `number`, an `uploadKey` and a missing original, and `attachOriginal`. `adminRoutes.ts` exposes them. A new `studio/tools/rooms/uploadBatch.ts` runs the two phases (small watermarked copy first, original second) with retries and no stop at the first failure. The old `uploadQueue` in `upload.ts` and its screens are NOT touched; slice 6 wires the engine into the phone and desktop screens (boards 13 to 17), the durable device queue and the wake lock.

**Tech Stack:** TypeScript, Cloudflare Pages Functions, D1 (tests use `scripts/lib/fake-d1.mjs`, node:sqlite), plain node test scripts.

**Spec:** `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` section 8 (Upload reliability) and `CLAUDE.md`.

## Global Constraints

- Clients must only ever receive the watermarked client copy of a sketch, never the original. Nothing here may add a route or field that serves `original_key` to a client.
- Numbers only rise and are never reused (`next_number` for sketches, `next_other_number` for the rest). A hold that is never used leaves a gap, like a deleted sketch.
- A refused upload leaves no orphan files (validate before `putFile`).
- Copy has no dots (no middle dot, ellipsis, arrows, check glyphs); error strings are plain sentences.
- Database change: a new file `db/rooms-2026-12-17-upload-safety.sql` (ALTER TABLE ... ADD COLUMN, CREATE TABLE IF NOT EXISTS) AND the same change in `db/rooms.sql`; `scripts/test-rooms-schema.mjs` must prove the upgrade file equals a fresh database. The migration has to be run on the live D1 by Chris (`npx wrangler d1 execute rdc-enquiries --remote --file=...`); add that step to `docs/rooms-setup.md`. Deploying the code before the migration breaks item uploads, so say so in the hand-off.
- Do not merge, deploy or open PRs unless Chris asks.

## Review Focus

- A retry after a lost response (same `uploadKey`, same room) returns the same item and stores no second file. Test: post twice, one row, one pair of bucket objects.
- The same `uploadKey` in another room is a different upload. Test: two rooms, same key, two items.
- A number that was not held for this room, or is already used, is refused and stores nothing. Test: another room's hold, an unheld number, a number used by an earlier item.
- Two reservations in a row never overlap, and a reservation counts up from `next_number` without touching an existing item. Test: reserve 3 then 2, five distinct numbers above every existing sketch.
- A reservation request is bounded: 1 to 500 numbers, whole numbers only; `kind` other than sketch/image/file is refused.
- Attaching an original to a deleted item, an item of another room, or a loom/portfolio item is refused; attaching twice is harmless (the second replaces the first and the old object is deleted).
- A batch where the first file fails still uploads every other file and reports the failure (engine). Test with a fake api.

---

### Task 1: Store: holds, upload keys, deferred originals

**Files:**
- Create: `db/rooms-2026-12-17-upload-safety.sql`
- Modify: `db/rooms.sql`, `src/lib/rooms/store.ts`, `scripts/test-rooms-schema.mjs` (add the new file to `UP`), `docs/rooms-setup.md`
- Test: `scripts/test-rooms-upload-store.mjs` (new), `scripts/test-rooms-schema.mjs`

**Interfaces:**
- Produces (`store.ts`):
  - `reserveNumbers(db: D1Like, roomId: number, kind: 'sketch' | 'image' | 'file', count: number, now: string): Promise<number[]>` consecutive numbers from the kind's counter (sketch uses `next_number`, the others `next_other_number`); counter advanced by `count`; rows in `room_number_holds(room_id, number, kind, created_at)`; fails `count must be a whole number, 1 to 500` and `invalid kind: ...`.
  - `addItem` input gains `uploadKey?: string` (1 to 80 chars, `[A-Za-z0-9_-]`) and `number?: number`. With `number`: it must be a hold of this room and kind (else fail `that number is not reserved for this room`), the hold is deleted in the same batch, the counter is NOT moved. With `uploadKey`: if a non-deleted item with this room and key exists it is returned unchanged (`addItem` returns `Item & {replayed?: true}`; the route uses `replayed` to skip storing files). Sketch and image no longer require `originalKey` when `input.originalLater === true`: the row is stored with `original_key` NULL and `original_saved = 0`.
  - `attachOriginal(db: D1Like, itemId: number, originalKey: string): Promise<{replaced: string | null}>` sets `original_key`, `original_saved = 1`, returns the previous key if any. Fails `only sketches, images and final files have an original` for other kinds.
- Columns: `room_items.upload_key TEXT`, `room_items.original_saved INTEGER NOT NULL DEFAULT 1`, unique index `room_items_upload_key ON room_items(room_id, upload_key) WHERE upload_key IS NOT NULL`; table `room_number_holds (room_id INTEGER NOT NULL REFERENCES rooms(id), number INTEGER NOT NULL, kind TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (room_id, number))`.

- [ ] **Step 1: Write the failing tests** in `scripts/test-rooms-upload-store.mjs` (use `fakeD1`, `checker`, `S.createRoom`, `S.listPhases` as `scripts/test-rooms-client.mjs` does): reserve 3 then 2 gives five distinct numbers all above the room's existing sketches and `next_number` ends 5 higher; reserve 0, 501, 1.5 and kind `loom` throw; `addItem` with a held number and `uploadKey: 'k1'` takes exactly that number, deletes the hold, leaves the counter alone; a second `addItem` with the same key returns the same id with `replayed: true` and the table holds one row; the same key in a second room makes a second item; an unheld number, another room's hold and an already-used number all throw `that number is not reserved for this room`; `originalLater: true` stores `original_key` null and `original_saved` 0 while a plain sketch without `originalKey` still throws; `attachOriginal` sets the key and flag, returns `{replaced: null}` then `{replaced: <first key>}` on a second call, and throws for a loom. Expected: FAIL (functions not defined).
- [ ] **Step 2: Run** `node --experimental-strip-types scripts/test-rooms-upload-store.mjs`. Expected: FAIL.
- [ ] **Step 3: Write the SQL** in both `db/rooms.sql` and the new upgrade file (header comment in the style of `db/rooms-2026-12-15-link-email.sql`), add the file to `UP` in `scripts/test-rooms-schema.mjs`, and add the run line to `docs/rooms-setup.md` next to the 2026-12-15 one.
- [ ] **Step 4: Implement** the three store functions as specified; `addItem` keeps its single `db.batch` transaction (insert with the explicit number, delete the hold, move the counter only when no number was given).
- [ ] **Step 5: Run** `test-rooms-upload-store.mjs`, `test-rooms-schema.mjs`, `test-rooms-store.mjs` (and any other `scripts/test-rooms-*.mjs` that calls `addItem`: `test-rooms-client.mjs`, `test-rooms-admin.mjs`). Expected: all pass.
- [ ] **Step 6: Commit** `rooms: reserved numbers, upload keys and deferred originals in the store`.

### Task 2: Admin routes

**Files:**
- Modify: `src/lib/rooms/adminRoutes.ts` (`stripKeys`, `items` POST, new routes)
- Test: `scripts/test-rooms-admin.mjs` (extend; it already signs Access JWTs and drives `onRequest`)

**Interfaces:**
- Consumes: Task 1 store functions.
- Produces (HTTP, all under `/api/rooms-admin`):
  - `POST /rooms/:id/numbers` JSON `{kind, count}` returns `{numbers: number[]}`; 400 with the store's message on bad input.
  - `POST /rooms/:id/items` accepts the new form fields `uploadKey`, `number`, and `originalLater=1` (then `original` may be absent for sketch and image; `client` is still required). A replayed key returns the existing item (200) and stores no file. Validation still happens before `putFile`.
  - `POST /items/:id/original` multipart `original` file: 200 `{ok: true}`; deletes a replaced object from the bucket; 404 for a deleted item; 400 `original file required`.
  - `stripKeys` output gains `originalSaved: boolean` and `uploadKey: string | null`.

- [ ] **Step 1: Write the failing tests**: reserve then upload two sketches with those numbers and keys, original omitted (`originalLater`), response has `originalSaved: false`, `hasOriginal: false`, bucket holds only the client copies; replay the first with the same key: same id, bucket object count unchanged; attach the original: `originalSaved: true`, `GET /items/:id/original` streams it; attach again replaces and the first object is gone from the bucket; a sketch posted without `original` and without `originalLater` is still a 400 and stores nothing; an unheld `number` is a 400 and stores nothing; attach to a deleted item and to a loom item are refused; the client room route (`/for/<slug>/files/<n>`, see `test-rooms-client.mjs`) for a sketch with a deferred original serves the client copy and for no number serves the original key. Expected: FAIL.
- [ ] **Step 2: Implement** the routes and fields; map store failures to 400 the way the existing `items` POST does.
- [ ] **Step 3: Run** `test-rooms-admin.mjs`, `test-rooms-client.mjs`, `test-rooms-access.mjs`. Expected: pass.
- [ ] **Step 4: Commit** `rooms: reserve numbers, upload keys and attach-original routes`.

### Task 3: The upload engine

**Files:**
- Create: `studio/tools/rooms/uploadBatch.ts`
- Test: `scripts/test-rooms-upload-batch.mjs` (new, pure node, fake api)

**Interfaces:**
- Consumes: Task 2 routes via `api: Env['api']` (same shape `upload.ts` uses).
- Produces:
```ts
export type BatchFile = {file: File; key: string}            // key: caller-made, stable across retries of this file
export type Prepared = {client: File; width: number; height: number}
export type BatchState = 'waiting' | 'copy' | 'original' | 'done' | 'failed'
export type BatchRow = {name: string; key: string; state: BatchState; id?: number; number?: number; originalSaved: boolean; error?: string}
export async function uploadBatch(files: BatchFile[], opts: {
  api: Env['api']; roomId: number; phaseId: number; kind: 'sketch' | 'image'; updateId?: number
  prepare: (f: File) => Promise<Prepared>            // makeClientVersion in the app, a stub in tests
  retries?: number            // default 3 tries per request
  sleep?: (ms: number) => Promise<void>   // default setTimeout; backoff 1000 * 2^try, test passes a no-op
  onRow: (row: BatchRow, all: BatchRow[]) => void
}): Promise<{rows: BatchRow[]; copiesIn: number; originalsIn: number; failed: BatchRow[]}>
```
Behaviour: sort by `byName`; reserve `files.length` numbers in one request and give them out in filename order; phase 1 posts each small copy with `{number, uploadKey: key, originalLater: 1}` one at a time; phase 2 attaches each original one at a time to the items that got a copy. A request that throws is retried with backoff up to `retries`, then that row is `failed` and the batch CARRIES ON with the next file. `failed` rows keep their key and reserved number so calling `uploadBatch` again with the same keys retries only what is missing (a replayed copy is returned, not duplicated). Rows whose copy failed skip phase 2.

- [ ] **Step 1: Write the failing tests** with a fake `api` that implements the three routes over an in-memory list: 5 files `s10, s2, s1, s3, s4` get numbers in natural filename order (s1 first); a copy that fails twice then succeeds ends `done` after 3 tries; a copy that always fails marks only that row `failed` while the other four are `done` and phase 2 ran for them; the original request failing for one file leaves `copiesIn` 5, `originalsIn` 4 and that row `originalSaved: false, state: 'failed'` with `id` and `number` still set; a second call with the same keys and an api that now works finishes the rest with no duplicate item (fake api asserts one item per key); `onRow` fires for every state change in order waiting, copy, original, done for a clean file; reservation is one request for the whole batch. Expected: FAIL.
- [ ] **Step 2: Implement** `uploadBatch` (and re-export `byName` from `upload.ts`, do not copy it).
- [ ] **Step 3: Run** `node --experimental-strip-types scripts/test-rooms-upload-batch.mjs`. Expected: pass.
- [ ] **Step 4: Commit** `rooms: the two-phase upload engine`.

### Task 4: Record, verify, hand off

**Files:**
- Modify: `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (section 8 status; section 10 step 4)

- [ ] **Step 1: Update the spec**: section 8 gets a status paragraph (backend and engine built on the branch, migration `db/rooms-2026-12-17-upload-safety.sql` must be run on live D1 BEFORE deploying, screens, durable IndexedDB queue, wake lock, pre-flight, verified finish and the sent-update hold are slice 6, old `uploadQueue` still in use).
- [ ] **Step 2: Run the regression** (each exit 0): `scripts/test-rooms-*.mjs` that are pure node (`store`, `schema`, `upload-store`, `upload-batch`, `admin`, `client`, `access`, `notify`, `deck-*`) and `test-rooms-screen.mjs`, `test-rooms-ui.mjs` (browser; proves the untouched old upload path still works). `node scripts/build-rooms-admin.mjs` must leave `public/rooms-admin/` unchanged (the engine is not imported yet); if it changed, commit it.
- [ ] **Step 3: Commit and push** `rooms: record upload reliability slice 5 in the spec`; do not merge or deploy.
