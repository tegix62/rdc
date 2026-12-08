# Room decks, stage 1: merge and data — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the rooms branch into `claude/kind-sagan-v7eu9n` and give its D1 store everything the deck needs: updates, Yes / No answers, per-room labels and deck settings, served through `roomView` and the admin / client endpoints.

**Architecture:** Merge `origin/claude/lucid-cannon-67gz2e` as is. Extend `db/rooms.sql` (fresh databases) plus one upgrade file (databases that already ran the old schema). Pure parsing / defaults live in a new `src/lib/rooms/deckData.ts`; SQL stays in `src/lib/rooms/store.ts`; `view.ts`, `adminRoutes.ts`, `clientRoutes.ts` and `notify.ts` gain the new fields and routes. No client-page or Studio UI changes in this stage.

**Tech Stack:** TypeScript run directly by Node 22 (`node scripts/x.mjs` importing `.ts`), `node:sqlite` via `scripts/lib/fake-d1.mjs`, Cloudflare D1 / Pages Functions.

**Spec:** `docs/superpowers/specs/2026-12-08-room-decks-design.md` (§1, §2, §5, §8 stage 1). Background: `docs/superpowers/specs/2026-12-03-client-rooms-design.md` (arrives with the merge).

## Global Constraints

- Never push to `main`; work and push on `claude/kind-sagan-v7eu9n`. No PR unless Chris asks.
- No model identifiers in commits or repo text. Every commit ends with:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01VbHYcm191JTMDjhoHuHQbA`
- Room material never goes to Sanity or the static build. `roomView` whitelists fields: no R2 keys, tokens or email addresses.
- Item numbers and update numbers only ever go up; a deleted one is never reused.
- Default labels and phase names are exactly the spec's §1 table (copied into Task 3).
- Test style: the repo's `checker()` from `scripts/lib/fake-d1.mjs` (`check(name, bool)`, `throws(fn)`, `done()`), one script per area, each listed in `.github/workflows/build-check.yml`.

## Review Focus

1. **A database that already ran the old `db/rooms.sql`** must upgrade cleanly and end with the same columns as a fresh one (Task 2 test `upgrade matches fresh`).
2. **Answering a locked or superseded question** (status `addressed` / `confirmed`, or superseded) must be refused, not silently overwrite (Task 4 tests).
3. **Draft updates must never reach a client** — not in `room.json`, not their items (Task 5 test `drafts hidden`).
4. **Malformed `labels_json` / `deck_json` / `layout_json`** (bad JSON, unknown keys, wrong types, over-long text) must be refused on write and fall back to defaults on read (Task 3 tests).
5. **A person from another room, or a revoked person,** must not answer a question by guessing a note id (Task 4 and Task 6 tests).

---

### Task 1: Merge the rooms branch

**Files:**
- Modify (conflicts): `.gitignore`, `studio/sanity.config.ts`, `studio/structure.ts`
- Modify: `.github/workflows/build-check.yml` (only if the auto-merge drops either side's steps)

**Interfaces:**
- Produces: the rooms code at its branch paths (`src/lib/rooms/*`, `db/rooms.sql`, `functions/for/[[path]].ts`, `functions/api/rooms-admin/[[path]].ts`, `scripts/test-rooms-*.mjs`, `scripts/lib/fake-d1.mjs`, `demo/rooms/*`, `studio/tools/RoomsTool.tsx`).

- [ ] **Step 1: Merge**

Run: `git fetch origin claude/lucid-cannon-67gz2e && git merge --no-ff origin/claude/lucid-cannon-67gz2e`
Expected: `CONFLICT` in exactly `.gitignore`, `studio/sanity.config.ts`, `studio/structure.ts`.

- [ ] **Step 2: Resolve by keeping both sides**

- `.gitignore`: keep `.superpowers/` (with its comment) and `dist-demo/`.
- `studio/sanity.config.ts`: import both `layoutsTool` and `roomsTool`; `tools: (prev) => [...prev, roomsTool, altTextTool, bulkSketchTool, layoutsTool]`.
- `studio/structure.ts`: keep the `PostLayoutView` import and the two `Kept layouts` / `Lattices` list items, inside the rooms branch's flattened sidebar.

- [ ] **Step 3: Verify both branches' checks still pass**

Run: `npm install && for f in scripts/test-rooms-*.mjs scripts/test-studio-lib.mjs scripts/test-layout-core.mjs scripts/test-schema-shape.mjs; do node $f || echo "FAIL $f"; done`
Expected: no `FAIL` line.

Run: `cd studio && npm install && npx tsc --noEmit -p . ; cd ..`
Expected: no new errors in `sanity.config.ts` / `structure.ts` (compare with `git stash`-free baseline: errors present before the merge are not this task's).

- [ ] **Step 4: Commit and push**

```bash
git commit --no-edit   # keep the merge message; append the two trailer lines
git push -u origin claude/kind-sagan-v7eu9n
```
Expected: CI `build-check` and `test-layout` green on the pushed commit.

---

### Task 2: Schema for updates, answers, labels and deck settings

**Files:**
- Modify: `db/rooms.sql`
- Create: `db/rooms-2026-12-08-decks.sql` (upgrade for databases that ran the old file)
- Create: `scripts/fixtures/rooms-2026-12-03.sql` (a byte-for-byte copy of `db/rooms.sql` as merged in Task 1, before this task's edits)
- Modify: `scripts/test-rooms-schema.mjs`, `docs/rooms-setup.md`

**Interfaces:**
- Produces (columns later tasks use):
  - `room_updates(id, room_id, phase_id, number, status CHECK IN ('draft','published') DEFAULT 'draft', published_at, date_label, words, next, loom_item_id, quote_note_id, set_source CHECK IN ('items','board') DEFAULT 'items', settings_json DEFAULT '{}', layout_json DEFAULT '{}', created_at, UNIQUE(room_id, number))`
  - `rooms`: `labels_json TEXT NOT NULL DEFAULT '{}'`, `deck_json TEXT NOT NULL DEFAULT '{}'`, `next_update_number INTEGER NOT NULL DEFAULT 1`
  - `room_items`: `update_id INTEGER REFERENCES room_updates(id)`, `width INTEGER`, `height INTEGER`
  - `room_notes`: `update_id INTEGER REFERENCES room_updates(id)`, `is_question INTEGER NOT NULL DEFAULT 0 CHECK (is_question IN (0,1))`, `answer TEXT CHECK (answer IN ('yes','no'))`, `answered_by_person_id INTEGER REFERENCES room_people(id)`, `answered_at TEXT`
  - `room_templates`: `labels_json TEXT NOT NULL DEFAULT '{}'`
  - Brand identity seed phases: `["Moodboard & discovery","Rough sketches","Choosing a direction","First designs","Refining","Final artwork","Delivery"]`

- [ ] **Step 1: Write the failing tests** in `scripts/test-rooms-schema.mjs`

```js
const fresh = fakeD1()
// helper: colNames(db, table) = (await db.prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY name`).all()).results.map((r) => r.name)
check('room_updates exists with status/set_source checks', /* insert status 'live' throws; set_source 'x' throws */)
check('rooms has labels_json, deck_json, next_update_number', /* names present */)
check('room_items has update_id, width, height', ...)
check('room_notes has update_id, is_question, answer, answered_by_person_id, answered_at', ...)
check("answer 'maybe' rejected by CHECK", ...)
check('Brand identity seed uses the plain phase names', phases[2] === 'Choosing a direction' && phases[6] === 'Delivery')
const old = fakeD1(readFileSync('scripts/fixtures/rooms-2026-12-03.sql', 'utf8') + readFileSync('db/rooms-2026-12-08-decks.sql', 'utf8'))
check('upgrade matches fresh', /* for every table: sorted column names equal between `old` and `fresh` */)
check('upgrade renames phases only when they are still the old default', /* a template saved with custom phases before the upgrade keeps them */)
```
Write real assertions for each placeholder comment; the helper queries `SELECT name FROM pragma_table_info('<table>') ORDER BY name`.

- [ ] **Step 2: Run to see them fail**

Run: `node scripts/test-rooms-schema.mjs`
Expected: FAIL on the new checks (missing table / columns, missing fixture).

- [ ] **Step 3: Implement**

Copy the fixture first (`cp db/rooms.sql scripts/fixtures/rooms-2026-12-03.sql`). Add the table and columns to the `CREATE TABLE` statements in `db/rooms.sql` and change the seed. The upgrade file uses `ALTER TABLE … ADD COLUMN` for each new column, `CREATE TABLE IF NOT EXISTS room_updates`, and
`UPDATE room_templates SET phases_json = '<new>' WHERE name = 'Brand identity' AND phases_json = '<old seed, exact>'`.
`docs/rooms-setup.md`: one paragraph — fresh setup runs `db/rooms.sql`; a database that already ran it runs `db/rooms-2026-12-08-decks.sql` once.

- [ ] **Step 4: Run to see them pass, plus the other rooms tests**

Run: `for f in scripts/test-rooms-*.mjs; do node $f || echo "FAIL $f"; done`
Expected: no `FAIL`.

- [ ] **Step 5: Commit** (`db/`, `scripts/fixtures/`, `scripts/test-rooms-schema.mjs`, `docs/rooms-setup.md`)

---

### Task 3: Labels, deck settings and layout parsing

**Files:**
- Create: `src/lib/rooms/deckData.ts`
- Create: `scripts/test-rooms-deckdata.mjs`; add it to `.github/workflows/build-check.yml` after `test-rooms-schema.mjs`

**Interfaces:**
- Produces:
  - `export const DEFAULT_LABELS: Readonly<Record<LabelKey, string>>`
  - `export type LabelKey` (the keys below)
  - `export function mergeLabels(...layers: (string | null | undefined)[]): Record<LabelKey, string>` — each layer is a JSON string (template, then room); later layers win; unparseable layers and unknown keys are ignored.
  - `export function validateLabels(json: string): string` — returns normalised JSON; throws `Error` on bad JSON, unknown key, non-string, empty after trim, or over 200 characters.
  - `export function fillLabel(text: string, vars: Record<string, number>): string` — replaces each `{name}` with `vars[name]`.
  - `export type DeckSettings = {lattice: 'six' | 'rail'; type: 'display' | 'two' | 'one'; inside: 'dealt' | 'grid' | 'cluster'; media: 0 | 1 | 2 | 3 | 4 | -3}`
  - `export const DEFAULT_DECK: DeckSettings = {lattice: 'six', type: 'display', inside: 'dealt', media: 2}`
  - `export function parseDeck(...layers: (string | null | undefined)[]): DeckSettings` — room `deck_json`, then update `settings_json`; invalid values ignored per key.
  - `export function validateDeck(json: string, {partial}: {partial: boolean}): string` — throws on bad JSON / unknown key / invalid value; `partial: true` allows missing keys (per-update overrides).
  - `export type Layout = {seed: number; pages: Record<string, number>; locks: string[]; phoneSeed: number}`
  - `export function parseLayout(json: string | null | undefined): Layout | null` — null when absent or invalid.
  - `export function validateLayout(json: string): string` — seeds are non-negative integers below 2^32; page keys match `/^\d+:\d+$/`; every lock is a key in `pages`; throws otherwise.

Label keys and defaults (spec §1, exact):

```ts
questionsOne: 'A question for you', questionsMany: 'Questions for you',
yes: 'Yes', no: 'No', youSaidYes: 'You said yes.', youSaidNo: 'You said no.', change: 'Change',
youAsked: 'You asked', agreed: 'Already agreed',
whereWeAre: 'Where we are', stepOf: 'Step {n} of {total}', done: 'Done', now: 'Now',
next: 'What happens next',
waitingOne: '1 question for you', waitingMany: '{n} questions for you', nothingNeeded: 'Nothing needed from you',
youPicked: 'You picked {n}', tapToEnlarge: 'Tap one to see it bigger.',
update: 'Update {n}', endOf: 'End of update {n}', startHere: 'Start here.',
pick: 'Pick', picked: 'Picked', youPickedThis: 'you picked this', menu: 'Menu', close: 'Close',
```

- [ ] **Step 1: Write the failing tests** (`scripts/test-rooms-deckdata.mjs`)

```js
check('defaults present', DEFAULT_LABELS.questionsOne === 'A question for you' && DEFAULT_LABELS.next === 'What happens next')
check('room overrides template overrides default', mergeLabels('{"next":"Coming up"}', '{"next":"Up next"}').next === 'Up next')
check('bad JSON layer ignored', mergeLabels('{oops', null).yes === 'Yes')
check('unknown key ignored on merge', !('bogus' in mergeLabels('{"bogus":"x"}')))
check('validate rejects unknown key', throws(() => validateLabels('{"bogus":"x"}')))
check('validate rejects 201 chars', throws(() => validateLabels(JSON.stringify({yes: 'x'.repeat(201)}))))
check('validate rejects blank', throws(() => validateLabels('{"yes":"  "}')))
check('fillLabel', fillLabel('Step {n} of {total}', {n: 2, total: 7}) === 'Step 2 of 7')
check('deck defaults', JSON.stringify(parseDeck(null)) === JSON.stringify({lattice: 'six', type: 'display', inside: 'dealt', media: 2}))
check('update overrides room per key', parseDeck('{"lattice":"rail"}', '{"media":4}').lattice === 'rail' && parseDeck('{"lattice":"rail"}', '{"media":4}').media === 4)
check('invalid deck value ignored on read', parseDeck('{"media":7}').media === 2)
check('validateDeck rejects media 7', throws(() => validateDeck('{"media":7}', {partial: true})))
check('validateDeck full needs all keys', throws(() => validateDeck('{"media":1}', {partial: false})))
check('layout round-trips', parseLayout('{"seed":5,"pages":{"2:0":9},"locks":["2:0"],"phoneSeed":3}').pages['2:0'] === 9)
check('lock not in pages rejected', throws(() => validateLayout('{"seed":5,"pages":{},"locks":["2:0"],"phoneSeed":3}')))
check('bad page key rejected', throws(() => validateLayout('{"seed":5,"pages":{"x":1},"locks":[],"phoneSeed":3}')))
check('invalid layout reads as null', parseLayout('{"seed":-1}') === null)
```
(`throws` here is the synchronous form; wrap in `async` if `checker().throws` is async.)

- [ ] **Step 2: Run to see it fail** — `node scripts/test-rooms-deckdata.mjs` → FAIL (module not found).
- [ ] **Step 3: Implement `src/lib/rooms/deckData.ts`** with the signatures above. No imports from `store.ts` (pure, usable by stage 2's browser code).
- [ ] **Step 4: Run to see it pass** — `node scripts/test-rooms-deckdata.mjs` → all checks pass.
- [ ] **Step 5: Commit.**

---

### Task 4: Store — updates, item and note fields, answers, room settings

**Files:**
- Modify: `src/lib/rooms/store.ts`
- Create: `scripts/test-rooms-updates.mjs`; add to `build-check.yml` after `test-rooms-notes.mjs`

**Interfaces:**
- Consumes: Task 2 columns; `validateLabels`, `validateDeck`, `validateLayout` from Task 3.
- Produces:
  - `export type Update = Record<string, any> & {id: number; room_id: number; phase_id: number; number: number; status: 'draft' | 'published'}`
  - `createUpdate(db, roomId, input: {phaseId: number; dateLabel?: string}, now): Promise<Update>` — draft; `number` from `rooms.next_update_number` in one batch that also increments it (same pattern as `addItem`); phase must belong to the room.
  - `UPDATE_EDITABLE = ['phase_id','date_label','words','next','loom_item_id','quote_note_id','set_source','settings_json','layout_json']`; `editUpdate(db, updateId, patch): Promise<void>` — refuses other keys; `settings_json` through `validateDeck(…, {partial: true})`; `layout_json` through `validateLayout`; `loom_item_id` must be a `loom` item of the same room; `quote_note_id` a note of the same room; `phase_id` a phase of the same room.
  - `publishUpdate(db, updateId, now): Promise<void>` — status `published`, `published_at = now` (kept on re-publish if already set); `date_label` defaults to `now` formatted `MMM D` (e.g. `Dec 4`) when empty.
  - `listUpdates(db, roomId, opts: {publishedOnly: boolean}): Promise<Update[]>` — ordered by `number`.
  - `getUpdate(db, updateId): Promise<Update | null>`
  - `addItem` input gains `updateId?: number; width?: number; height?: number` (update must belong to the room; width/height positive integers ≤ 20000 or omitted).
  - `setItemUpdate(db, itemId, updateId: number | null): Promise<void>` (same-room check).
  - `addNote` input gains `updateId?: number; isQuestion?: boolean` (`isQuestion` only with `kind: 'decision'` and no `authorPersonId`).
  - `setNoteUpdate(db, noteId, updateId: number | null): Promise<void>` (same-room check).
  - `answerQuestion(db, noteId, personId, answer: 'yes' | 'no' | null, now): Promise<'ok' | 'not-a-question' | 'locked' | 'superseded'>` — person must be un-revoked and in the note's room, else `'not-a-question'`; `status` in (`addressed`,`confirmed`) → `'locked'`; superseded → `'superseded'`; `null` clears answer, answerer and time.
  - `EDITABLE` (room) gains `labels_json` (through `validateLabels`) and `deck_json` (through `validateDeck(…, {partial: false})`).
  - `listNotes` rows carry the new columns unchanged.

- [ ] **Step 1: Write the failing tests** (`scripts/test-rooms-updates.mjs`)

```js
const r = await S.createRoom(db, {slug: 'halfmoon-coffee', company: 'Halfmoon Coffee', templateName: 'Brand identity', status: 'active'}, now)
const ph = await S.listPhases(db, r.id)
const u1 = await S.createUpdate(db, r.id, {phaseId: ph[0].id}, now)
const u2 = await S.createUpdate(db, r.id, {phaseId: ph[1].id}, now)
check('updates numbered 1, 2 and start as drafts', u1.number === 1 && u2.number === 2 && u1.status === 'draft')
check('phase from another room refused', await throws(() => S.createUpdate(db, other.id, {phaseId: ph[0].id}, now)))
check('editUpdate refuses unknown key', await throws(() => S.editUpdate(db, u1.id, {number: 9})))
check('editUpdate refuses bad layout', await throws(() => S.editUpdate(db, u1.id, {layout_json: '{"seed":-1}'})))
check('editUpdate refuses a non-loom as loom_item_id', await throws(() => S.editUpdate(db, u1.id, {loom_item_id: sketch.id})))
await S.publishUpdate(db, u2.id, '2026-12-04T15:00:00Z')
check('publish sets status, time and date label', (await S.getUpdate(db, u2.id)).status === 'published' && (await S.getUpdate(db, u2.id)).date_label === 'Dec 4')
check('publishedOnly hides drafts', (await S.listUpdates(db, r.id, {publishedOnly: true})).map((u) => u.number).join() === '2')
check('numbers never reused', /* delete-free: create u3 → number 3 even after editing others */)
check('addItem stores update, width, height', it.update_id === u2.id && it.width === 1600 && it.height === 1200)
check('addItem refuses width 0', await throws(() => S.addItem(db, r.id, {...base, width: 0}, now)))
const q = await S.addNote(db, r.id, {kind: 'decision', source: 'call', body: 'Should the half-moon be its own separate badge, apart from the name?', isQuestion: true, updateId: u2.id}, now)
check('question stored', q.is_question === 1 && q.update_id === u2.id)
check('isQuestion on a client note refused', await throws(() => S.addNote(db, r.id, {kind: 'note', source: 'page', body: 'x', authorPersonId: jordan.id, isQuestion: true}, now)))
check('answer yes', (await S.answerQuestion(db, q.id, jordan.id, 'yes', now)) === 'ok')
check('answer stored with who and when', /* row.answer==='yes', answered_by_person_id===jordan.id, answered_at===now */)
check('change to no', (await S.answerQuestion(db, q.id, jordan.id, 'no', now)) === 'ok')
check('clear', (await S.answerQuestion(db, q.id, jordan.id, null, now)) === 'ok' /* and answer is null */)
check('plain decision is not a question', (await S.answerQuestion(db, plainDecision.id, jordan.id, 'yes', now)) === 'not-a-question')
check('person from another room refused', (await S.answerQuestion(db, q.id, outsider.id, 'yes', now)) === 'not-a-question')
check('revoked person refused', (await S.answerQuestion(db, q.id, revoked.id, 'yes', now)) === 'not-a-question')
await S.setNoteStatus(db, q.id, 'addressed')
check('addressed question locked', (await S.answerQuestion(db, q.id, jordan.id, 'yes', now)) === 'locked')
check('superseded question refused', /* supersede an open question, answer the old one → 'superseded' */)
check('room labels validated', await throws(() => S.updateRoom(db, r.id, {labels_json: '{"bogus":"x"}'})))
await S.updateRoom(db, r.id, {labels_json: '{"next":"Up next"}', deck_json: '{"lattice":"rail","type":"one","inside":"grid","media":4}'})
check('room labels and deck saved', /* getRoom values equal the normalised JSON */)
```
Fill every comment with the real assertion.

- [ ] **Step 2: Run to see it fail** — `node scripts/test-rooms-updates.mjs` → FAIL (`createUpdate` is not a function).
- [ ] **Step 3: Implement** in `store.ts` with the signatures above; keep existing functions' behaviour.
- [ ] **Step 4: Run all rooms tests** — `for f in scripts/test-rooms-*.mjs; do node $f || echo "FAIL $f"; done` → no `FAIL`.
- [ ] **Step 5: Commit.**

---

### Task 5: `roomView` serves updates, labels and deck settings

**Files:**
- Modify: `src/lib/rooms/view.ts`, `src/lib/rooms/clientRoutes.ts` (`loadData` loads updates and the template)
- Create: `scripts/test-rooms-view.mjs`; add to `build-check.yml` after `test-rooms-updates.mjs`

**Interfaces:**
- Consumes: Task 3 `mergeLabels`, `parseDeck`, `parseLayout`; Task 4 `listUpdates`.
- Produces: `RoomData` gains `updates: Update[]` (published only) and `template: {labels_json: string} | null`. The view (status `active` and `closed`) gains:
  - `labels: Record<LabelKey, string>` — `mergeLabels(template.labels_json, room.labels_json)`
  - `deck: DeckSettings` — `parseDeck(room.deck_json)`
  - `updates: Array<{number, phase: string, dateLabel, words: string[] /* split on blank lines */, next, loom: {src, caption} | null, quote: {body, author} | null, setSource: 'items' | 'board', settings: DeckSettings /* parseDeck(room.deck_json, update.settings_json) */, layout: Layout | null, items: ItemOut[], questions: QuestionOut[], agreed: NoteOut[], asked: NoteOut[]}>`, ordered by `number`
  - `ItemOut` gains `width`, `height` (null when unknown)
  - `QuestionOut = {id, body, answer: 'yes' | 'no' | null, answeredBy: string | null, answeredAt: string | null, locked: boolean}`; `agreed` = that update's confirmed non-question decisions; `asked` = its change requests (`body`, `scopeNote`)
  - Existing fields stay unchanged (stage 2 removes what the old page used).
  - Pitch / off views unchanged. Closed: updates present; every `QuestionOut.locked` is true.

- [ ] **Step 1: Write the failing tests** (`scripts/test-rooms-view.mjs`) — build a room through the store (two updates, one draft; a question, an agreed decision, a change request, a loom, a quote note, items with width/height), call `roomView(await loadDataForTest(...), 'active')` (export `loadData` from `clientRoutes.ts` for tests) and assert:

```js
check('drafts hidden', v.updates.map((u) => u.number).join() === '1')
check('draft items hidden', !JSON.stringify(v).includes(draftItemCaption))
check('labels merged', v.labels.next === 'Up next' && v.labels.yes === 'Yes')
check('deck per update', v.updates[0].settings.media === 4 && v.updates[0].settings.lattice === 'rail')
check('words split into paragraphs', v.updates[0].words.length === 2)
check('question shape', q.body.startsWith('Should') && q.answer === null && q.locked === false)
check('agreed and asked separated', v.updates[0].agreed.length === 1 && v.updates[0].asked[0].scopeNote.startsWith('My answer'))
check('items carry proportions', v.updates[0].items[0].width === 1600)
check('no R2 keys or emails', !/original_key|client_key|@example\.com/.test(JSON.stringify(v)))
check('closed locks questions', roomView(data, 'closed').updates[0].questions.every((x) => x.locked))
check('pitch view unchanged', !('updates' in roomView(data, 'pitch')))
```

- [ ] **Step 2: Run to see it fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run all rooms tests** → no `FAIL`.
- [ ] **Step 5: Commit.**

---

### Task 6: Endpoints — compose and publish updates, answer questions

**Files:**
- Modify: `src/lib/rooms/adminRoutes.ts`, `src/lib/rooms/clientRoutes.ts`, `src/lib/rooms/notify.ts`
- Modify: `scripts/test-rooms-admin.mjs`, `scripts/test-rooms-client.mjs`, `scripts/test-rooms-notify.mjs`

**Interfaces:**
- Consumes: Task 4 store functions.
- Produces (admin, all behind the existing Access check and origin guard):
  - `GET rooms/<slug>/updates` → every update incl. drafts
  - `POST rooms/<slug>/updates` `{phaseId, dateLabel?}` → the new draft
  - `PATCH updates/<id>` → `editUpdate` (400 with the thrown message on refusal)
  - `POST updates/<id>/publish`
  - `POST items/<id>/update` `{updateId | null}`; `POST notes/<id>/update` `{updateId | null}`
  - `POST rooms/<slug>/items` form fields gain `updateId`, `width`, `height`; `POST rooms/<slug>/notes` gains `updateId`, `isQuestion`
  - `PATCH rooms/<slug>` accepts `labels_json`, `deck_json`
- Produces (client): `POST answer` `{noteId: number, answer: 'yes' | 'no' | null}` → `200 {ok: true}`; `409 {error}` for `locked` / `superseded`; `404` for `not-a-question`; read-only room → existing `403`. On `ok` with a non-null answer, `notify({type: 'answered', body: <question>, answer})`.
- `RoomEvent.type` gains `'answered'` and an optional `answer` field; `subjectFor` → `` `${company}: ${person} answered ${answer === 'yes' ? 'yes' : 'no'}` ``.

- [ ] **Step 1: Write the failing tests** — in the existing scripts, following their request helpers:

```js
// test-rooms-admin.mjs
check('create, edit, publish an update', created.status === 200 && edited.status === 200 && published.status === 200)
check('PATCH update with bad layout → 400', bad.status === 400)
check('room labels via PATCH', patched.status === 200)
check('room PATCH bad labels → 400', badLabels.status === 400)
// test-rooms-client.mjs
check('answer yes → 200 and emails Chris', res.status === 200 && sent.some((e) => e.subject === 'Halfmoon Coffee: Jordan answered yes'))
check('answer clear → 200, no email', ...)
check('answer locked → 409', ...)
check('answer someone else\'s room note → 404', ...)
check('answer in closed room → 403', ...)
check('room.json carries updates and labels', json.updates.length === 1 && json.labels.yes === 'Yes')
// test-rooms-notify.mjs
check('answered subject', subjectFor({type: 'answered', company: 'Halfmoon Coffee', slug: 'x', person: 'Jordan', answer: 'no'}) === 'Halfmoon Coffee: Jordan answered no')
```

- [ ] **Step 2: Run to see them fail.**
- [ ] **Step 3: Implement.** Add `'answer'` to the client's allowed POST routes list.
- [ ] **Step 4: Run all rooms tests** → no `FAIL`.
- [ ] **Step 5: Commit.**

---

### Task 7: Demo room as updates, in plain words

**Files:**
- Modify: `demo/rooms/backend.ts` (the demo seed), `scripts/build-rooms-demo.mjs` only if the seed lives there
- Modify: `scripts/test-rooms-admin.mjs` or the demo's own check, if one exists, to cover the seed

**Interfaces:**
- Consumes: Task 6 admin endpoints (the demo seeds through the real admin API).

- [ ] **Step 1: Write the failing check** — after seeding, the demo's Halfmoon Coffee room has two published updates through `GET rooms/halfmoon-coffee/updates`: update 1 (phase "Moodboard & discovery", `set_source: 'board'`, words `On our call you said: honest, warm, like an old 1950s coffee counter. Not cute.` / `These are pictures I collected to match that. Tap the ones that feel like you.`, next `First sketches arrive Dec 4.`) and update 2 (phase "Rough sketches", the sketches, a loom captioned `A 6-minute video of me walking you through them`, quote `Really into #9 and #14. Could #20 work as a cup sleeve?` by Jordan, the question `Should the half-moon be its own separate badge, apart from the name?`, agreed `The name will be hand-drawn. A simpler font is used only when it is very small.`, change request `Can we add a holiday version for the cups?` with scope note `My answer: yes, as an extra. It costs $450 and adds 4 days.`, next `Pick up to 3 sketches you like by Friday. The week after, I will develop 3 of them further.`).
- [ ] **Step 2: Run to see it fail.**
- [ ] **Step 3: Rewrite the seed** with that content (the spec trial's sample copy); keep Sample Co.
- [ ] **Step 4: Run** the demo build (`node scripts/build-rooms-demo.mjs`) and all rooms tests → build succeeds, no `FAIL`.
- [ ] **Step 5: Commit and push**; confirm CI green.
