# Rooms upload screens and device queue (slice 6) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sketch uploads in the Studio (phone and desktop) use the two-phase engine from slice 5: a pre-flight sheet, a two-bar progress panel that pauses and resumes, a queue kept on the device so a closed tab or locked phone loses nothing, a wake lock, a "did not finish" banner on return, "Original waiting" markers, a warning when sending with originals missing, and a verified finish.

**Architecture:** Pure helpers first (`preflight.ts`), then an IndexedDB queue (`deviceQueue.ts`) behind a small store interface, then one React panel `UploadPanel.tsx` that owns the states (preflight, running, paused, done) and drives `uploadBatch`. `DropZone` in `SketchDrop.tsx` hands sketch files to the panel; mood-board images and final files keep the old `uploadQueue`. Boards 13 to 17 in `docs/superpowers/specs/rooms-ux-mockups/` are the look.

**Tech Stack:** React 19, plain elements on narrow (no Sanity UI text fields), `studio/tools/rooms/ui/*` parts, IndexedDB, Screen Wake Lock API, Playwright (Chromium) against `dist-demo/rooms-demo.html`.

**Spec:** `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` section 8, and `CLAUDE.md`. Backend and engine: `docs/superpowers/plans/2026-12-17-rooms-upload-reliability-slice-5.md` (built).

## Global Constraints

- Look: two fonts (Inter Tight, Gothic A1), navy/ink/white/light gray plus one alert red, square corners, no transparency, no gray text, no dots in copy (no middle dot, ellipsis, arrows, check glyphs; drawn `Icon` only). Touch targets at least 44px on narrow. All strings in `studio/tools/rooms/ui/copy.ts`.
- On narrow screens use plain elements (`RButton`, `RoomsTextInput`, `RoomsCheckbox`), never Sanity UI buttons for new controls or text fields.
- Clients must only ever receive the watermarked client copy; nothing here changes what a client is served.
- Originals stay private and are still uploaded; the full original is never skipped, only sent second.
- iOS Safari cannot upload in the background and may lack the wake lock: the panel must work without it (say so in a line) and resume safely. Verified in Chromium only; say so in the hand-off.
- After changing any Rooms tool file run `node scripts/build-rooms-admin.mjs` and commit `public/rooms-admin/`.
- Do not merge, deploy or open PRs unless Chris asks. The slice 5 migration (`db/rooms-2026-12-17-upload-safety.sql`) must be run on the live D1 before any deploy of slices 5 or 6.
- Out of scope: photo cleanup ("Clean up lighting", another chat), and holding a batch back from the client of an already SENT update (needs a server-side hidden state; recorded as open in the spec, today a sent update's new sketches appear as their copies arrive).

## Review Focus

- Closing the tab mid-batch and reopening: the banner counts what is in the room and what waits, Resume finishes only the missing originals and copies, no duplicates, numbers unchanged. Test: run half a batch, drop the page state, reload, resume.
- Phone locked or tab hidden mid-upload: the panel pauses (not fails), then resumes on return. Test with `visibilitychange`.
- Wake lock unsupported or refused: upload still runs and the panel says the screen may sleep. Test with `navigator.wakeLock` undefined.
- Storage full or IndexedDB unavailable (private mode): upload still runs, the panel says it cannot be resumed after closing. Test with a store that throws.
- Duplicates: a file with the same name and size as one already in the update is flagged and Skip works; Add anyway uploads it. A non-picture is listed as skipped, not failed.
- Two drops at once, or a drop while a batch runs: the second is refused with a line saying why, never interleaved.
- Failure of one file never stops the others; the end screen names the failed file and Retry sends only it.
- Verified finish: it compares the keys sent with the room's items from the server, so a sketch that vanished shows "11 of 12 in the room".

---

### Task 1: Pre-flight and queue storage

**Files:**
- Create: `studio/tools/rooms/preflight.ts`, `studio/tools/rooms/deviceQueue.ts`
- Test: `scripts/test-rooms-preflight.mjs` (pure node), `scripts/test-rooms-device-queue.mjs` (Playwright, Chromium, serves a bundled copy from a fake http origin because IndexedDB is unavailable on `file://` and `about:blank`)

**Interfaces:**
- Produces (`preflight.ts`):
```ts
export type Existing = {name: string; size: number}                 // files already in this update (item caption or filename, original size where known)
export type Repeat = {file: File; matches: string}
export type Preflight = {accepted: File[]; skipped: string[]; repeats: Repeat[]; count: number; bytes: number; cellular: boolean}
export function preflight(files: File[], existing: Existing[], opts: {onlyImages: boolean; connection?: {type?: string; effectiveType?: string; saveData?: boolean}}): Preflight
export function sizeText(bytes: number): string   // "48 MB", "1.2 GB", "900 KB"; no dots in the unit words
export function rangeText(numbers: number[]): string  // "6 to 17"; a single number "6"; empty ""
```
`accepted` is every picture (repeats included); `skipped` names non-pictures when `onlyImages`; `cellular` is true when `connection.type === 'cellular'` or `effectiveType` is `2g`/`3g`; a repeat is same name AND same size.
- Produces (`deviceQueue.ts`):
```ts
export type QueueRecord = {id: string; roomId: number; phaseId: number; updateId?: number; kind: 'sketch'; label: string; createdAt: number;
  files: {key: string; name: string; size: number; type: string; blob: Blob}[]; reserved: Record<string, number>}
export interface QueueStore { put(r: QueueRecord): Promise<void>; all(): Promise<QueueRecord[]>; remove(id: string): Promise<void> }
export function idbStore(): QueueStore            // database "rooms-upload-queue", object store "batches", key "id"
export function memoryStore(): QueueStore         // for tests and as the fallback when IndexedDB throws
export async function safeStore(): Promise<{store: QueueStore; durable: boolean}>  // durable false when idbStore cannot open or write a probe record
export function newBatchId(): string               // crypto.randomUUID()
```

- [ ] **Step 1: Write the failing tests.** `test-rooms-preflight.mjs`: 12 files of 4 MB each gives `count` 12, `sizeText(bytes)` "48 MB"; a PDF with `onlyImages` lands in `skipped` and not in `accepted`; `IMG_1.jpg` 100 bytes with an existing `{name: 'IMG_1.jpg', size: 100}` is a repeat, a same-name different-size file is not; `connection {type:'cellular'}` and `{effectiveType:'3g'}` are cellular, `{type:'wifi'}` and undefined are not; `rangeText([6,7,8,9,10,11,12,13,14,15,16,17])` is `6 to 17`, `[6]` is `6`, `[6,9]` is `6 to 9`; no dot-like character in any returned text. `test-rooms-device-queue.mjs`: bundle `deviceQueue.ts` with esbuild (as `test-rooms-admin.mjs` does), load it on a page served from `http://queue.test/` via `page.route`, put a record with two Blobs, `all()` returns it with blob bytes intact, `remove` empties it, `safeStore()` is durable on that origin, and on `file://` it is `durable: false` and still works (memory). Expected: FAIL.
- [ ] **Step 2: Implement** both files; `safeStore` probes by putting and removing a tiny record.
- [ ] **Step 3: Run** both tests. Expected: pass.
- [ ] **Step 4: Commit** `rooms: upload pre-flight and the device queue`.

### Task 2: The upload panel

**Files:**
- Create: `studio/tools/rooms/UploadPanel.tsx`, `studio/tools/rooms/wakeLock.ts`
- Modify: `studio/tools/rooms/SketchDrop.tsx` (DropZone for `kind === 'sketch'` renders the panel; other kinds unchanged), `studio/tools/rooms/ui/copy.ts` (new `COPY.upload` group, all strings from boards 13 to 17), `studio/tools/rooms/upload.ts` (unchanged API)
- Test: `scripts/test-rooms-upload-ui.mjs` (Playwright, 390 phone and 1440 desktop, demo page), update `scripts/test-rooms-screen.mjs` where it asserts the old stop-at-first-failure behaviour for sketches (a failed sketch no longer stops the run: the others go up, the failed one is named, Retry sends only it)

**Interfaces:**
- Consumes: `uploadBatch`, `BatchRow`, `BatchResult` (`uploadBatch.ts`), `preflight`, `sizeText`, `rangeText`, `safeStore`, `QueueRecord`, `newBatchId`, `makeClientVersion` (`../../lib/roomsWatermark`), `Env['api']`.
- Produces (`wakeLock.ts`): `export async function keepAwake(): Promise<{release: () => Promise<void>; held: boolean}>` (held false when unsupported or refused; re-requests on `visibilitychange` back to visible while not released).
- Produces (`UploadPanel.tsx`): `export function UploadPanel(props: {env: Env; roomId: number; phaseId: number; updateId?: number; disclaimer: string; existing: Existing[]; files: File[]; resume?: QueueRecord; onDone: (r: {inRoom: number; numbers: number[]}) => Promise<unknown>; onClose: () => void})` with `data-upload` states `preflight | running | paused | done`.
- The panel, per boards: **preflight** (count, size, numbers it will take as `rangeText`, cellular line, repeats with Skip it or Add anyway, Add N photos, Cancel); **running** (two bars: "Sketches in the room N of M" and "Originals saved N of M", per-file Copy and Original marks, wake lock line saying held or not, Pause); **paused** (when the page is hidden or Pause is pressed: counts, Resume, Finish later; waiting files stay in the device queue); **done** (verified finish: re-read the room's items from `GET /rooms/:id`, count the keys sent that appear, "12 of 12 in the room" and "12 of 12 originals saved", skipped files named, failed files named with Retry, "See the sketches" and "Add more").
- It saves a `QueueRecord` before phase 1 starts, updates `reserved` after reservation, and removes the record only when every original is saved. A resumed record rebuilds `BatchFile`s from the stored blobs and passes `reserved`.
- A second `go` while a batch runs is refused with `COPY.upload.busy`.

- [ ] **Step 1: Write the failing tests** in `test-rooms-upload-ui.mjs` (seed helpers as in `test-rooms-browse-editor.mjs`): choosing 5 generated pictures on phone shows the preflight with "5 photos" and the sketch numbers range; Add starts and ends on the done state reading "5 of 5 in the room" and "5 of 5 originals saved", the room's items have `originalSaved` true and numbers in filename order; a repeat file is flagged, Skip it leaves it out; a PDF in the choice is named as skipped; with `navigator.connection` stubbed cellular the preflight shows the cellular line; with `navigator.wakeLock` deleted the running state says the screen may sleep and the upload still finishes; with IndexedDB made to throw (stub `indexedDB.open`) the upload finishes and the panel says it cannot resume after closing; dispatching `visibilitychange` hidden mid-run shows paused with Resume, Resume finishes; one file made to fail (route intercept on its uploadKey) leaves the rest done and names it, Retry uploads only it and ends 5 of 5; reload mid-batch (abort the page after the copies are in, before originals) and the resume path finishes with no duplicate items; no dot-like character in any state's text; no sideways scroll at 390; every button at least 44px high on the phone. Update `test-rooms-screen.mjs` as named above. Expected: FAIL.
- [ ] **Step 2: Implement** `wakeLock.ts`, the copy strings, `UploadPanel.tsx` (plain elements and `RButton`; progress bars are plain divs with a solid fill, no transparency), and the DropZone hook-up (the panel replaces the dashed strip's progress text while open).
- [ ] **Step 3: Run** `test-rooms-upload-ui.mjs`, `test-rooms-screen.mjs`, `test-rooms-phone-ui.mjs`. Expected: pass.
- [ ] **Step 4: Commit** `rooms: the two-phase upload panel`.

### Task 3: Return banner, markers and the send warning

**Files:**
- Create: `studio/tools/rooms/UploadResume.tsx`
- Modify: `studio/tools/rooms/Composer.tsx` (or `RoomScreen.tsx`, whichever owns the update screen: it shows the banner and the send warning), `studio/tools/rooms/SketchDrop.tsx` (thumb marker), `studio/tools/rooms/ui/copy.ts`
- Test: `scripts/test-rooms-upload-return.mjs` (Playwright)

**Interfaces:**
- Consumes: `safeStore().store.all()`, `UploadPanel` `resume` prop, items with `originalSaved` from the room GET.
- Produces: `UploadResume(props: {env: Env; roomId: number; updateId?: number; onResume: (r: QueueRecord) => void})` renders "An upload did not finish" with "N sketches are in the room. M of their originals are still waiting on this phone", Resume and Not now (Not now hides it for this visit only; the record stays). Sketch thumbs whose item has `originalSaved === false` show an "Original waiting" tag (`RTag` kind `waiting`). Publishing an update that has sketches with `originalSaved === false` asks first with "N originals are still waiting. Send anyway?" (Send, Wait).

- [ ] **Step 1: Write the failing tests**: a stored record for this room and update shows the banner with the right counts on both viewports; Resume opens the panel at running and finishes; Not now hides it and a reload shows it again; a record for another room does not show; a sketch with `originalSaved` false shows the tag and one with true does not; Send changes on such an update shows the question, Wait cancels with nothing sent, Send sends; with every original saved there is no question. Expected: FAIL.
- [ ] **Step 2: Implement** the banner, the tag and the send question (the existing `sure` dialog from `Env` is acceptable on desktop; on narrow use a plain confirm panel like the Remove two-tap pattern already in `PhoneBlockList`).
- [ ] **Step 3: Run** `test-rooms-upload-return.mjs`, `test-rooms-upload-ui.mjs`, `test-rooms-phone-room.mjs`, `test-rooms-composer.mjs`. Expected: pass.
- [ ] **Step 4: Commit** `rooms: finish an interrupted upload, mark waiting originals, warn before sending`.

### Task 4: Rebuild, verify, record

**Files:**
- Modify: `public/rooms-admin/` (generated), `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (section 8 status, section 11 open items)

- [ ] **Step 1: Rebuild** `node scripts/build-rooms-admin.mjs` and `node scripts/build-rooms-demo.mjs`.
- [ ] **Step 2: Run the full set** (each exit 0): all `scripts/test-rooms-*.mjs` that exist plus `test-production-check.mjs`.
- [ ] **Step 3: Screenshots** of preflight, running, paused, banner and done at 390 and 1440, compared with boards 13 to 17.
- [ ] **Step 4: Update the spec**: section 8 status (screens, device queue, wake lock, resume banner, markers, send warning built on the branch; unverified on iOS Safari; the hold-for-sent-update and photo cleanup still open), and tell Chris what to check on a real iPhone: lock the phone mid-batch, close the tab mid-batch, airplane mode mid-batch, a 40-photo batch on cellular. Commit and push; do not merge or deploy.
