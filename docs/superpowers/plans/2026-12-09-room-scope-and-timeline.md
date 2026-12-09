# Room scope paste-in, links and real-weeks timeline: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let Chris paste a contract's scope into Studio and get an editable draft of the room's scope fields and stages, show real calendar weeks in the room, and put a Pay link (everyone) and a Contract link (one signer only) in the room.

**Architecture:** New nullable columns (room start date and pay link, person contract link, stage week range and one-liner). A pure `buildTimeline` turns plan + actual stage dates into drawable weeks; `roomView` carries `timeline` and `links`; the deck's menu draws them. A pure rule-based `splitScope` runs in Studio; one server route `scope-apply` writes the reviewed result.

**Tech Stack:** TypeScript (Astro/Cloudflare Functions, D1), React + @sanity/ui Studio, node test scripts with `scripts/lib/fake-d1.mjs`, Playwright for browser tests.

**Spec:** `docs/superpowers/specs/2026-12-09-room-scope-and-timeline-design.md`

## Global Constraints

- Never auto-publish to clients. Studio writes nothing to a room until Chris presses "Use this"; a room with no published update shows no scope, timeline or links to a client (test in Task 2).
- No money anywhere in this feature: no price, fee, royalty or rate field. The splitter withholds money text; nothing stores it.
- Plain client wording; hard edges, 1px boxes, compact UI. No apologies or praise in copy.
- Links accept `http://` or `https://` only, on write and again at render; any other scheme is refused / not drawn.
- The Contract link is stored per person and is never in any other person's room JSON, the preview person's, or any admin list that clients can reach.
- Migrations: new SQL file under `db/` (Chris runs it) and the same columns in `db/rooms.sql`; `ALTER TABLE ... ADD COLUMN` only.
- Phone view must not break: `scripts/test-rooms-phone.mjs` stays green. No new phone design.
- Tests: `scripts/test-rooms-*.mjs`, helper `checker()` from `scripts/lib/fake-d1.mjs`, last line `all passed`. Suites: `.superpowers/sdd/2026-12-09-rooms-one-update-screen/unit.sh` and `browser.sh`.
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VbHYcoZSWUh6SP8zj79q6C`. Do not open a pull request.

## Review Focus

- A room that has scope, start date, stage weeks and links but no published update: the client page must show none of it.
- `javascript:` (or any non-http) in Pay or Contract link: refused on write; if one is in the database anyway, not drawn.
- Another person's room.json, the preview person's, and the admin people list used by Studio's client-facing preview must not contain the signer's contract URL (assert the URL string is absent from `JSON.stringify` of the other views).
- Timeline edge inputs: start date in the future (current week before week 1), no stage with weeks, a stage with only one of from/to, today far beyond the last planned week, a stage finished before it started week-wise. None may throw; the room just draws less.
- Paste edge inputs: empty string, CRLF line endings, no tabs (table flattened to lines), quoted multi-line table cells, text with only money lines. None may throw; unplaced text is returned in `other`.
- Re-pasting the same scope must not duplicate stages (match by name, ignoring case and surrounding space).

---

### Task 1: Columns, store functions, apply route

**Files:**
- Create: `db/rooms-2026-12-09-scope-timeline.sql`
- Modify: `db/rooms.sql`, `src/lib/rooms/store.ts`, `src/lib/rooms/adminRoutes.ts`
- Test: `scripts/test-rooms-store.mjs`, `scripts/test-rooms-schema.mjs`, `scripts/test-rooms-admin.mjs`

**Interfaces:**
- Produces (columns): `rooms.project_start TEXT`, `rooms.pay_url TEXT`, `room_people.contract_url TEXT`, `room_phases.plan_from_week INTEGER`, `room_phases.plan_to_week INTEGER`, `room_phases.plan_note TEXT`, all nullable, no defaults.
- Produces (store.ts):
  - `EDITABLE` gains `'project_start'` (null or `YYYY-MM-DD` that parses as a real date) and `'pay_url'` (null or http/https URL, max 1000 chars); invalid → existing `fail()`.
  - `setPhasePlan(db, phaseId: number, plan: {fromWeek: number | null; toWeek: number | null; note?: string | null}): Promise<void>` — both weeks null, or both whole numbers 1..104 with `fromWeek <= toWeek`; note trimmed, max 300 chars, empty → null.
  - `setContractUrl(db, personId: number, url: string | null): Promise<void>` — null or http/https URL; throws `fail('no such person')` for an unknown id.
  - `applyScope(db, roomId: number, input: {deliverables?: string | null; revisions?: string | null; processLine?: string | null; projectStart?: string | null; stages?: {name: string; fromWeek: number | null; toWeek: number | null; note?: string | null}[]}): Promise<Phase[]>` — validates everything first, then writes. A scope string is written only if non-empty after trim (never blanks an existing field); `undefined`/`null` project start leaves it alone. A stage whose `name` matches an existing stage of the room (lowercased, trimmed) gets `setPhasePlan`; otherwise `addPhase` then `setPhasePlan`. Returns `listPhases`.
- Admin routes (`adminRoutes.ts`): `PATCH /phases/:id` accepts optional `plan: {fromWeek, toWeek, note}` besides `name`; `PATCH /people/:id` with `{contractUrl}` calls `setContractUrl`; `POST /rooms/:id/scope-apply` with the `applyScope` input returns `{phases}`; room `PATCH` already routes `project_start` and `pay_url` through `updateRoom`. The people list in `GET /rooms/:id` keeps stripping `token_hash` only (Chris sees contract URLs; Studio is behind Access).

- [ ] **Step 1: Write failing tests.**
  - schema: running `db/rooms-2026-12-09-scope-timeline.sql` on a database built from the previous files adds the six columns; applying `rooms.sql` fresh has them too.
  - store: `updateRoom(db, id, {pay_url: 'javascript:alert(1)'})` throws; `{project_start: '2026-13-40'}` throws; `{project_start: '2026-03-02', pay_url: 'https://pay.example.com/x'}` saves.
  - store: `setPhasePlan` with `{fromWeek: 3, toWeek: 2}` throws; `{fromWeek: 2, toWeek: 3, note: ' Rolling revisions '}` stores note `Rolling revisions`; `{fromWeek: null, toWeek: null}` clears.
  - store: `applyScope` with stages `[{name: 'rough sketches ', fromWeek: 1, toWeek: 2}, {name: 'Final files', fromWeek: 3, toWeek: 3, note: 'x'}]` on a room that has `Rough sketches` updates that stage and appends `Final files` (count +1); calling it again leaves the count unchanged; `{deliverables: ''}` leaves the existing deliverables untouched; an invalid stage in the list means nothing at all is written.
  - store: `setContractUrl` rejects `ftp://x`, stores `https://sign.example.com/a`, and `listPeople` shows it only on that person.
  - admin: `POST /rooms/:id/scope-apply` returns phases with `plan_from_week`; `PATCH /people/:id` with `{contractUrl: 'javascript:x'}` returns 400.
- [ ] **Step 2: Run the three test files.** Expected: the new checks FAIL (columns and functions missing), nothing else changes.
- [ ] **Step 3: Implement** the SQL file (with the "run once, second run fails harmlessly" header like `rooms-2026-12-09-sketch-numbers.sql`), the `rooms.sql` columns, the store functions and the routes. One shared helper `cleanUrl(v: unknown, label: string): string | null` in store.ts for the http(s) rule.
- [ ] **Step 4: Run** `bash .superpowers/sdd/2026-12-09-rooms-one-update-screen/unit.sh`. Expected: `unit: all passed`.
- [ ] **Step 5: Commit** `rooms: scope/timeline columns, plan and link store functions`.

### Task 2: Timeline function and room view

**Files:**
- Create: `src/lib/rooms/timeline.ts`, `scripts/test-rooms-timeline.mjs`
- Modify: `src/lib/rooms/view.ts`, `src/lib/rooms/clientRoutes.ts`, `.github/workflows/build-check.yml` (add the new test line after `test-rooms-view.mjs`)
- Test: `scripts/test-rooms-timeline.mjs`, `scripts/test-rooms-view.mjs`

**Interfaces:**
- Consumes: Task 1 columns on `Room`, `Phase`, `Person`.
- Produces (timeline.ts):
  ```ts
  export type TimelineStage = {name: string; status: 'done'|'current'|'upcoming'; planFrom: number|null; planTo: number|null; note: string|null;
    drawFrom: number|null; drawTo: number|null; state: 'planned'|'running'|'over'|'early'|'on-plan'};
  export type Timeline = {start: string; weeks: {n: number; from: string; to: string; current: boolean}[]; stages: TimelineStage[]};
  export function buildTimeline(input: {start: string|null; today: string;
    phases: {name: string; status: string; plan_from_week: number|null; plan_to_week: number|null; plan_note: string|null; started_at: string|null; ended_at: string|null}[]}): Timeline | null
  ```
  Week `n` runs `start + 7(n-1)` to `+6` (UTC days, `YYYY-MM-DD`); a date's week is `floor(days since start / 7) + 1`. Returns `null` when `start` is null/unparseable or no stage has a complete plan. Per stage: upcoming → draw the plan (`state 'planned'`); current → `drawFrom` = week of `started_at` (clamped to ≥1) else `planFrom`, `drawTo` = `max(planTo ?? todayWeek, todayWeek)`, `state` `'over'` if `planTo` set and `todayWeek > planTo`, else `'running'`; done → `drawFrom` as current, `drawTo` = week of `ended_at` (≥ `drawFrom`), `state` `'early'` if `drawTo < planTo`, `'over'` if `drawTo > planTo`, else `'on-plan'`; a stage with no plan and no actual start has null draws. `weeks` covers 1 to the largest of every plan/draw end; `current` marks today's week when it falls inside.
- Produces (view.ts): `roomView(data, status, today = new Date().toISOString().slice(0, 10))` adds `timeline: Timeline | null` and `links: {pay: string | null; contract: string | null}`. `RoomData` gains `viewerContractUrl?: string | null`; `loadData` fills it from the viewing person's `contract_url` (null for the preview person, regardless of column). `links.contract` is `viewerContractUrl` only.

- [ ] **Step 1: Write failing tests.**
  - timeline (pure): start `2026-03-02`, stages Work Begins 1–1, Strategy 2–2 (current, started `2026-03-10`), Final 3–3 upcoming, today `2026-03-12` → weeks 1..3, week 2 `current`, Strategy `running`, Final `planned` with draw 3–3; today `2026-03-25` → Strategy `over`, `drawTo` 4, weeks length 4; a done stage planned 2–3 that ended `2026-03-12` → `early`, `drawTo` 2; a done stage planned 1–1 ended `2026-03-12` → `over`; start in the future (today before start) → no week `current`, no throw; all stages without weeks → `null`; start null → `null`; a stage with one of from/to null → treated as no plan.
  - view: `roomView` output has `timeline` and `links.pay`; Jordan's JSON has `links.contract` equal to his URL, while Morgan's JSON and the preview person's JSON do not contain that URL string anywhere (`!JSON.stringify(v).includes(url)`).
  - view/client: a room with scope, start, weeks, pay and contract set but zero published updates → the client-facing JSON served for the page contains none of `timeline` data, scope text, pay or contract (if it does, gate these fields on `updates.length > 0` in `roomView`).
- [ ] **Step 2: Run** `node scripts/test-rooms-timeline.mjs` and `node scripts/test-rooms-view.mjs`. Expected: FAIL (module missing / fields missing).
- [ ] **Step 3: Implement** `buildTimeline`, wire `roomView` and `loadData`, add the CI line.
- [ ] **Step 4: Run** unit.sh. Expected: `unit: all passed`.
- [ ] **Step 5: Commit** `rooms: real-weeks timeline and per-person contract link in room view`.

### Task 3: Draw the timeline and links in the room

**Files:**
- Modify: `src/lib/rooms/deckData.ts` (labels), `src/lib/rooms/deck/types.ts`, `src/lib/rooms/deck/fromView.ts`, `src/lib/rooms/deck/render.ts`, `src/styles/room.css`
- Test: `scripts/test-rooms-deck-render.mjs`, `scripts/test-rooms-phone.mjs`, `scripts/test-rooms-screen.mjs`

**Interfaces:**
- Consumes: `timeline` and `links` from Task 2 (`View` in `fromView.ts` gains both; `DeckRoom` gains `timeline: Timeline | null` and `links: {pay: string|null; contract: string|null}`).
- Produces: label keys in `DEFAULT_LABELS`: `timeline: 'Timeline'`, `week: 'Week {n}'`, `pastPlan: 'A little past the plan'`, `finishedEarly: 'Finished early'`, `contract: 'Contract'`, `pay: 'Pay'`. `renderTimeline(ctx: Ctx): string` in render.ts (empty string when `ctx.room.timeline` is null) and `renderLinks(ctx: Ctx): string`; both called from `renderMenu` (timeline after the stage rows, links after it, before `scopeHtml`).
- Markup contract (tests assert it): `<section class="tl">` containing a header `<div class="tl-weeks">` with one cell per week (`<span class="tl-w cur">` for the current week) showing `Week n` and the short date (`Mar 2`); then one `<div class="tl-row" data-state="…">` per stage with the stage name, its note when present, and a bar `<span class="tl-bar" style="grid-column:{drawFrom} / {drawTo+1}">`; `over` rows carry the `pastPlan` text, `early` rows the `finishedEarly` text; stages with null draws get a row with no bar. Links render only when the URL starts with `http://` or `https://`, as `<a href target="_blank" rel="noopener">`, escaped.

- [ ] **Step 1: Write failing tests.** Render test builds a Ctx with a timeline (reuse the Task 2 scenario) and asserts: three week cells, exactly one `cur`; the `over` row contains `A little past the plan` and a `grid-column:2 / 5` bar; a stage without draws has no `tl-bar`; with `links.contract = 'javascript:alert(1)'` no `<a` for Contract is rendered, while `https://pay.example.com/x` renders a Pay anchor with `rel="noopener"`; with `timeline: null` and no links `renderMenu` output is unchanged from before (compare against the existing golden test expectations). Phone test: open the menu at phone width in the demo with a timeline present; the timeline fits the viewport width without horizontal scroll and its link buttons are ≥ 44px tall. Screen test: Studio preview of a demo room shows the timeline.
- [ ] **Step 2: Run** the render test. Expected: FAIL (functions and labels missing).
- [ ] **Step 3: Implement** types, labels, render functions and CSS (1px boxes, hard edges, bars as solid blocks, `over` bars lighter with a 1px dashed outline; the CSS grid has one column per week).
- [ ] **Step 4: Run** unit.sh and browser.sh. Expected: both `all passed`.
- [ ] **Step 5: Commit** `rooms: draw timeline and links in the room menu`.

### Task 4: The contract-scope splitter

**Files:**
- Create: `src/lib/rooms/scopePaste.ts`, `scripts/fixtures/scope-sample.txt`, `scripts/test-rooms-scope-paste.mjs`
- Modify: `.github/workflows/build-check.yml` (add the test line)
- Test: `scripts/test-rooms-scope-paste.mjs`

**Interfaces:**
- Produces:
  ```ts
  export type ScopeDraft = {processLine: string; deliverables: string; revisions: string;
    stages: {name: string; fromWeek: number | null; toWeek: number | null; note: string}[];
    other: string; leftOutMoney: string[]};
  export function splitScope(text: string): ScopeDraft
  ```
  Pure, no I/O, never throws. Normalizes CRLF. Rules: a line (or a `;`-separated clause of a bullet) counts as money when it matches `/\$|royalt|addendum|\bfees?\b|per hour|\/\s*(hour|hr)\b/i`; money clauses go to `leftOutMoney` and never into another field; the rest of a bullet stays. Title lines matching `/scope of work/i` or `/^rumeau design co$/i` are dropped. The sentence containing `process deliverables` (any case) → `processLine`. Bullets (`•`, `-`, `–`, `*`, `1.`, `1)`) under a heading that matches `/deliverables/i` → `deliverables` joined by newline, except a bullet mentioning `revision` → `revisions` (money clause removed). Table: rows whose first tab-separated cell is `Phase`, `Timeline` or `Milestones` (case-insensitive); cells may be quoted with line breaks inside (join with `, `). In the `Phase` row a cell `Week N` gives that column week N and an empty cell inherits the previous column's week; the `Timeline` row's cell in each column is the stage name, the `Milestones` row's cell is its note; each stage's `fromWeek` and `toWeek` are that column's week. Anything not placed above → `other`, one line per original line. With no tabs, table lines are not parsed and fall into `other`.
- `scripts/fixtures/scope-sample.txt` is Chris's real "Part II" text with real tab characters in the table rows (Phase / Timeline / Milestones rows as in his contract: Week 1 header, an empty header cell, Week 2, Week 3; stages Work Begins, Discovery / Research, Strategy / Dev, Final Deliverables; the Design Deliverables bullets including the `$250` flat fee, the `Designs 2-5 - Royalty model per Addendum A` line, the final-files line, and `Minor revisions included; out-of-scope changes billed at $60/hour`; the final milestone cell ends with `Minor Revisions Deadline: March 13, 2026`).

- [ ] **Step 1: Write the fixture and failing tests**, all against that fixture unless stated:
  - `processLine` is the `Only the Final Deliverables … research purposes only.` sentence pair (starts `Only the Final Deliverables`).
  - `deliverables === 'Final files in all required formats (.png, .jpg, print-ready, etc.)'`.
  - `revisions === 'Minor revisions included'`.
  - `stages` equals four entries: Work Begins 1–1, Discovery / Research 1–1, Strategy / Dev 2–2, Final Deliverables 3–3, and the last note ends `Minor Revisions Deadline: March 13, 2026`.
  - `leftOutMoney` contains the flat-fee line, the royalty line and `out-of-scope changes billed at $60/hour`; `JSON.stringify` of every other field has no `$`.
  - `other` contains `Project: Star Cadet Merch Design …` and no title lines.
  - Edge: `splitScope('')`, CRLF version of the fixture (same result), a no-tab version (no stages, table text in `other`), a quoted multi-line Milestones cell version (same stages), text of only money lines (all fields empty, `leftOutMoney` filled) — none throw.
- [ ] **Step 2: Run** `node scripts/test-rooms-scope-paste.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `splitScope` to those rules; add the CI line.
- [ ] **Step 4: Run** the test, then unit.sh. Expected: `all passed`, `unit: all passed`.
- [ ] **Step 5: Commit** `rooms: rule-based contract scope splitter`.

### Task 5: Studio: paste screen, week fields, links

**Files:**
- Create: `studio/tools/rooms/PasteScope.tsx`
- Modify: `studio/tools/rooms/Drawer.tsx` (Room details: Project starts, Payment link, per-stage weeks and one-liner in `Stages`, the "Paste scope from contract" button), the People panel in `studio/tools/rooms/RoomScreen.tsx` (per-person Contract link), `scripts/test-rooms-screen.mjs`
- Test: `scripts/test-rooms-screen.mjs`

**Interfaces:**
- Consumes: `splitScope` (Task 4, imported from `../../../src/lib/rooms/scopePaste`), admin routes from Task 1.
- Produces: `PasteScope({env, full, reload, onClose})` dialog: a textarea and "Read it" button; then an editable review with: the three scope fields (textareas, prefilled; when the room already has text in a field, a read-only "Now:" line shows it above the proposal, so a re-paste never overwrites unseen), proposed stages (checkbox default on, name, from week, to week, note, remove), "Start date" input when the room has none, a read-only "Left out: money" list, an editable "Other notes" box (review only, never stored; the text says so in plain words), and "Use this" / "Cancel". "Use this" posts only ticked stages and non-empty fields to `/rooms/:id/scope-apply`, then reloads.

- [ ] **Step 1: Write failing browser checks** in `test-rooms-screen.mjs` (demo room, existing helpers): open Room details, set Project starts, Pay link (an invalid `javascript:` value shows the server's error and saves nothing), a stage's weeks; in People set a Contract link on one person only; open the paste dialog, paste `scripts/fixtures/scope-sample.txt`, "Read it", see four proposed stages and the money list with three entries; untick one stage, edit the deliverables text, "Use this"; confirm the saved scope fields and stage weeks via the Studio view; paste again and "Use this": stage count unchanged; the client preview shows the Pay button and (as the signer's preview) not the other person's Contract link.
- [ ] **Step 2: Run** `node scripts/test-rooms-screen.mjs`. Expected: new checks FAIL.
- [ ] **Step 3: Implement** the dialog and fields. Use existing `Field`, `Dialog`/`ask` patterns in the folder; no modal chains (the review replaces the textarea in the same dialog).
- [ ] **Step 4: Run** browser.sh and unit.sh. Expected: both `all passed`.
- [ ] **Step 5: Commit** `rooms: paste scope from contract, week fields and links in Studio`.

### Task 6: Demo, docs and CI

**Files:**
- Modify: `demo/rooms/backend.ts` (demo room has a start date, stage weeks, a Pay link, one person with a Contract link), `docs/rooms-setup.md` (migration step, what the new fields do, Adobe Sign link is for the signer only), `.github/workflows/test-rooms-deck.yml` and `.github/workflows/build-check.yml` if any new script is missing from them
- Test: `scripts/test-rooms-demo.mjs`, `scripts/test-workflows.mjs`

- [ ] **Step 1: Write failing checks:** the built demo page (`node scripts/build-rooms-demo.mjs`) opens the menu and shows the timeline and a Pay button; `test-workflows.mjs` passes only when the two new unit tests are listed in `build-check.yml`.
- [ ] **Step 2: Run** `node scripts/test-rooms-demo.mjs` and `node scripts/test-workflows.mjs`. Expected: new checks FAIL.
- [ ] **Step 3: Implement** the demo data, docs (migration command `npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-09-scope-timeline.sql` and the order: run it before using the new fields in production), workflow lines.
- [ ] **Step 4: Run** unit.sh and browser.sh. Expected: both `all passed`.
- [ ] **Step 5: Commit** `rooms: demo data, setup docs and CI for scope and timeline`, then push the branch.
