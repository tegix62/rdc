# Rooms: one update screen — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Studio Rooms screen's phases / items / updates / words split with one screen per update, fix the client-page bugs Chris found, and make the server match (progress on Send, per-update mood board, no pitch status).

**Architecture:** Server changes land first in `src/lib/rooms/store.ts` (+ one D1 migration), then the view and deck learn a per-update mood board as its own block, then the Studio's `RoomEditor` is replaced by a `RoomScreen` that wraps a slimmed `Composer` (left: update form; right: preview with a page rail). The deck engine (lattices, dealer, hand pages) is reused unchanged except for the new `board` block.

**Tech Stack:** TypeScript, React + @sanity/ui (Studio), Cloudflare Pages Functions + D1 + R2, Node test scripts (`scripts/test-rooms-*.mjs`, fake D1 in `scripts/lib/fake-d1.mjs`), Playwright on the demo (`scripts/build-rooms-demo.mjs` → `dist-demo/rooms-demo.html`).

**Spec:** `docs/superpowers/specs/2026-12-09-rooms-one-update-screen-design.md`

## Global Constraints

- Never auto-publish: nothing reaches a client except through **Send to client** / **Send changes**.
- Words on Chris's main screen: Update, Stage, Send to client, Send changes, Rearrange, Open as client, Copy link, What they said, Room details, Try another layout, Keep this layout, Edit by hand → (gone, implicit), Back to automatic, Snap to grid, Add to this page, Move off this page, Show large, For you. No "running order", "own page", "deal", "lock", "ledger", "setup" outside Rearrange/Settings.
- Look: hard square edges, 1px boxes, compact spacing, no pills; heavier bottom edge only on Send to client.
- Client wording stays plain (questions as questions, Yes/No one tap, "Change" to undo).
- Tests print `ok`/`FAIL` lines then `all passed` (use `checker()` from `scripts/lib/fake-d1.mjs`). New test scripts that need no browser are added to `.github/workflows/build-check.yml` next to the other `test-rooms-*` lines; browser ones to `.github/workflows/test-rooms-deck.yml`.
- Commits end with the attribution lines from the session; push to `claude/brave-cori-ij0id0`.
- Plan-time deviations from the spec (Claude's calls, tell Chris at the end): "In person" note source dropped (the `source` CHECK would need a table rebuild; Text · Email · Call only); per-stage "Next" text dropped (the update's own "What happens next" field stays, under More); "Copy link" mints a fresh link and retires the old one after a confirm (tokens are stored hashed, so an old link can't be shown again).

## Review Focus

1. **Draft mood-board images leaking:** an image dropped into a draft's mood board must not be fetchable by a client (`/for/<slug>/files/<n>`) until an update that picks it is sent. → test in Task 4.
2. **Send changes on an old update moving progress:** re-sending Update 1 after Update 3 is out must not move progress back to Update 1's stage. → test in Task 3.
3. **100-file drop:** uploads run one at a time with progress; a failure on file 37 keeps 1–36, says which file failed, and lets Chris retry the rest. → test in Task 7.
4. **Reordering sketches after Send:** numbers of a sent update never change (client notes say "#11"). → test in Task 3.
5. **First Send with nobody in the room:** Send must ask "Who is this for?" and give the link, not send into an empty room silently. → test in Task 9.

---

### Task 1: Bring in the unmerged branch

**Files:** none new; merges `origin/claude/kind-sagan-v7eu9n` (commits 4ab4422 default review link, 2fd937f Open as client, 052492e docs).

- [ ] **Step 1:** `git fetch origin claude/kind-sagan-v7eu9n && git merge --no-edit FETCH_HEAD`. Resolve conflicts, if any, in favour of the branch.
- [ ] **Step 2:** Run every non-browser rooms test: `for f in scripts/test-rooms-*.mjs; do grep -q chromium $f || node $f | tail -1; done`. Expected: every line `all passed`.
- [ ] **Step 3:** Note from the merged code the exact endpoint and Studio helper "Open as client" uses (Task 9 consumes it). Push.

### Task 2: Client-page bugs — Loom autoplay, hidden cover type, scaled-down page

Use superpowers:systematic-debugging for each; reproduce on the demo (`node scripts/build-rooms-demo.mjs`, open `dist-demo/rooms-demo.html`) and on the Studio preview iframe.

**Files:**
- Modify: `src/lib/rooms/deck/render.ts` (`loomEmbed`, cover drawing), `src/styles/room.css` (cover layering), `studio/tools/rooms/Preview.tsx` (page scale)
- Check: any site-wide in-view video script (`grep -rn "play()" src/scripts`) that may reach room iframes
- Test: `scripts/test-rooms-deck-render.mjs`, `scripts/test-rooms-deck-browser.mjs`

- [ ] **Step 1: failing tests**
  - render test `loom embed loads paused`: `loomEmbed('https://www.loom.com/share/b2fec915dd034052b22fb4e4aa605c26')` returns a URL whose query sets Loom's no-autoplay parameter (find the one Loom honours; check `https://www.loom.com/embed/<id>?autoplay=0` in Chromium: the player must show its play button and `video.paused === true` after 3 s), and the rendered iframe has no `autoplay` in `allow`.
  - browser test `cover type visible`: on the demo's halfmoon-coffee cover page, the company name element's computed colour is white, it is not covered (`document.elementFromPoint` at its centre returns it or a descendant), and its box lies inside the navy cover.
  - browser test `preview page fills column`: in the composer preview at 1500px viewport, the selected desktop page's rendered width ≥ 95% of the preview column's inner width.
- [ ] **Step 2:** run them; expect FAIL on each (if `cover type visible` passes on the demo, reproduce with testbrand's data: company "testbrand", no intro, one update in "Moodboard & discovery", and add that as the fixture).
- [ ] **Step 3:** fix root causes. No `z-index` band-aids without knowing why the type is behind.
- [ ] **Step 4:** run the three plus all `test-rooms-deck-*` scripts; expect `all passed`.
- [ ] **Step 5:** commit `fix(rooms): Loom loads paused, cover type shows, preview page fills its column`.

### Task 3: Store — progress follows Send, new updates copy the last, sketch reorder, no pitch

**Files:**
- Create: `db/rooms-2026-12-09-one-screen.sql`
- Modify: `db/rooms.sql` (same columns for fresh installs), `src/lib/rooms/store.ts`, `src/lib/rooms/adminRoutes.ts`
- Test: `scripts/test-rooms-updates.mjs`, `scripts/test-rooms-store.mjs`, `scripts/test-rooms-schema.mjs`

**Interfaces (Produces):**
- `syncProgress(db: D1Like, roomId: number, now: string): Promise<void>` — the published update with the highest `number` decides the current stage: phases with lower `position` → `done` (keep existing `ended_at`, else `now`), equal → `current`, higher → `upcoming` (clear `started_at`/`ended_at`). No published update → leave phases as they are.
- `publishUpdate` calls `syncProgress` after publishing.
- `createUpdate(db, roomId, input: {phaseId?: number; dateLabel?: string; blocks?: unknown; hand?: unknown}, now)` — `phaseId` now optional: defaults to the previous update's `phase_id`, else the room's first phase. When a previous update exists and `blocks` is not given, copies its `blocks_json`, `settings_json` and `board_json`. Never copies `layout_json`, words, next, loom, items or notes.
- `reorderUpdateItems(db: D1Like, updateId: number, itemIds: number[]): Promise<void>` — `itemIds` must be exactly the update's non-deleted `sketch` items; reassigns their existing numbers (sorted ascending) in the new order. Refused (`fail('a sent update keeps its numbers')`) when the update is published.
- `recordAnswer(db: D1Like, noteId: number, answer: 'yes' | 'no' | null, now: string): Promise<void>` — Chris logs an answer that came by text/email: sets `answer`, `answered_at`, `answered_by_person_id = NULL`. Only for `is_question` notes.
- `createRoom` default status `'active'`; `setRoomStatus` refuses `'pitch'` (`fail('pitch is retired')`).
- `room_updates.board_json TEXT NOT NULL DEFAULT '[]'` (migration + rooms.sql); migration also runs `UPDATE rooms SET status = 'active' WHERE status = 'pitch'` and sets the first phase `current` for those rooms if none is.
- Routes: `POST /rooms` also creates Update 1 (draft, first phase) and returns `{...room, firstUpdateId}`; `POST /updates/:id/items/order` `{itemIds}` → `reorderUpdateItems`; `POST /notes/:id/answer` `{answer}` → `recordAnswer`.

- [ ] **Step 1: failing tests** in `test-rooms-updates.mjs`:
  - `send moves progress to the update's stage`: publish an update in phase 3 → phases 1–2 `done`, 3 `current`, 4+ `upcoming`.
  - `a later update in an earlier stage moves progress back`: then publish update in phase 2 (higher number) → 2 `current`, 3 `upcoming`.
  - `re-sending an old update does not move progress`: publish u1 (phase 1) after u3 (phase 3) is out → still phase 3 current.
  - `new update copies stage, order and mood board of the last`: create u2 with no input after u1 has phase 2, custom blocks, board `[{"a":3}]` → same phase_id, blocks_json, board_json; `layout_json === '{}'`, `words === null`.
  - `reorder renumbers a draft's sketches`: items #4,#5,#6 → order [6,4,5] by id → numbers become 4,5,6 on items (old #6, #4, #5).
  - `a sent update keeps its numbers`: reorder after publish throws.
  - `Chris logs a texted answer`: `recordAnswer(q, 'yes')` → answer `yes`, `answered_by_person_id === null`, `answered_at === now`.
  - in `test-rooms-store.mjs`: `new rooms start active with stage 1 current`; `pitch is refused`.
  - in `test-rooms-schema.mjs`: migration file applies on a fresh `db/rooms.sql` + earlier migrations and adds `board_json`.
- [ ] **Step 2:** run; expect FAIL.
- [ ] **Step 3:** implement the interfaces above.
- [ ] **Step 4:** run all non-browser `test-rooms-*`; fix tests that assumed `pitch` defaults by passing `status: 'pitch'`-free fixtures. Expect `all passed`.
- [ ] **Step 5:** commit `feat(rooms): progress follows Send; new updates start from the last; sketch reorder; pitch retired`.

### Task 4: Per-update mood board in store, view and visibility

**Files:**
- Modify: `src/lib/rooms/store.ts` (`editUpdate` accepts `board_json`), `src/lib/rooms/clientRoutes.ts` (`visibleItems`), `src/lib/rooms/view.ts` (`updateOut.board`; drop `pitch` branch, `pitchRefs`)
- Test: `scripts/test-rooms-view.mjs`, `scripts/test-rooms-access.mjs`, `scripts/test-rooms-updates.mjs`

**Interfaces (Produces):**
- `board_json`: JSON array, ≤ 200 entries, each `{a: number, big?: true}` (Are.na block number in `room_arena_blocks`) or `{i: number, big?: true}` (room item number, kind `image`, not deleted); at most 3 `big`; no duplicates. `editUpdate` refuses anything else with a plain message.
- Mood-board drops are items with `kind: 'image'`, `update_id: NULL`, `phase_id` = the open update's stage.
- `visibleItems(items, phases, status, publishedUpdates: Set<number>, boardItemNumbers: Set<number>)` — an `image` item with `update_id == null` is visible only if its number is in `boardItemNumbers` (numbers picked by any published update's `board_json`); everything else as today minus the `pitch` case.
- `updateOut(u).board: {label: string; number: number; src: string; ratio: number; big: boolean}[]` — in `board_json` order; Are.na entries `label 'M<n>'`, `src /for/<slug>/arena/<n>`, `ratio 1`; item entries `label '<n>'`, `src /for/<slug>/files/<n>`, ratio from width/height.
- `roomView` no longer returns `pitchRefs`; `status === 'off'` still returns only `{status, company}`.

- [ ] **Step 1: failing tests:**
  - updates: `board accepts arena and image refs`, `board refuses a fourth big`, `board refuses another room's item`, `board refuses a sketch`.
  - access: `a draft's mood-board image is not served` (GET `/for/<slug>/files/<n>` with a client token → 404) and `served once an update that picks it is sent`.
  - view: `update carries its mood board in order` (labels `['M3','12','M1']`, `big` flags).
- [ ] **Step 2:** run; FAIL. **Step 3:** implement. **Step 4:** all non-browser rooms tests `all passed`.
- [ ] **Step 5:** commit `feat(rooms): each update picks its own mood board`.

### Task 5: Deck — a "Mood board" block beside "Sketches"; questions first; earlier updates quiet

**Files:**
- Modify: `src/lib/rooms/deck/blocks.ts` (new type `board`, `WORDING.board = ['tapToEnlarge']`, default ACTIVE order), `src/lib/rooms/deck/types.ts` (`DeckUpdate.board`), `src/lib/rooms/deck/compose.ts` (`tilesFor`), `src/lib/rooms/deck/phone.ts`, `src/lib/rooms/deck/render.ts`, `src/lib/rooms/deck/fromView.ts`, `src/scripts/room/room.ts`, `studio/tools/rooms/blocksUi.ts` (`BLOCK_NAME.board = 'Mood board'`, `BLOCK_NAME.set = 'Sketches'`)
- Test: `scripts/test-rooms-blocks.mjs`, `scripts/test-rooms-deck-compose.mjs`, `scripts/test-rooms-deck-blocks.mjs`, `scripts/test-rooms-deck-browser.mjs`

**Interfaces (Produces):**
- `tilesFor(u: DeckUpdate, room: DeckRoom, which: 'sketches' | 'board'): Tile[]` — `sketches`: the update's `sketch` and `image` items that have `update_id` (as today's items path); `board`: `u.board`, `big` first, tile `source: 'board'`. Old updates with `setSource === 'board'` and empty `u.board` keep today's behaviour (room board, anchors first) so testbrand still draws.
- The `board` piece deals like the `set` piece in `cluster` mode by default.
- New ACTIVE default order: `cover, questions, video, words, set, board, media, quote, asked, agreed, files, ask, progress, next`.
- Client page (`room.ts`): shows the latest sent update's pages; earlier sent updates appear as a list "Earlier updates" (`Update 2 · Dec 10`, one per line) after the last page; tapping one shows that update instead (URL `?u=<number>`, back to latest via "Latest update"). Phone same, as a list at the end of the scroll. "Nothing to look at yet" stays for zero sent updates. Remove pitch rendering.

- [ ] **Step 1: failing tests:**
  - blocks: `default order puts questions right after the cover and mood board after sketches`.
  - compose: `an update with sketches and a mood board deals both sets` (pages contain tiles labelled `'4'` and `'M3'` in separate pieces); `old board-sourced update still draws the room board`.
  - browser: `client sees only the latest update, earlier ones listed` (demo room with 2 sent updates: `.fr[data-update="1"]` absent, text "Earlier updates" present, clicking "Update 1" shows `.fr[data-update="1"]`).
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** all rooms tests incl. browser ones `all passed`; `node scripts/test-rooms-deck-stress.mjs` unchanged.
- [ ] **Step 5:** commit `feat(rooms): mood board is its own block; questions first; earlier updates listed`.

### Task 6: Preview — page rail, select by click, implicit hand edit, plain words

**Files:**
- Modify: `studio/tools/rooms/Preview.tsx`, `studio/tools/rooms/HandEditor.tsx`, `studio/tools/rooms/Composer.tsx` (preview toolbar)
- Test: `scripts/test-rooms-composer.mjs` (demo, Playwright)

**Interfaces:**
- `Preview` props gain `selected: number` (page index) and `onSelect(i: number)`; renders a vertical rail of page thumbnails (same render, scaled) left of one large selected page; ↑/↓ keys move selection. Phone mode: rail hidden, phone column as today.
- On the selected page, a 1px toolbar inside the page frame: **Try another layout** (`reshape`), **Keep this layout** (`toggleLock`), and on hand pages **Back to automatic** (`giveBackPage`). The old fixed top strip of per-page controls is removed.
- Dragging or resizing a box on a dealt selected page commits `takeOverPage` first, then applies the move, in one change. Hand pages show "Made by hand · Back to automatic".
- `HandEditor` words: Free → checkbox **Snap to grid** (checked = `!hand.free`); Pull on → **Add to this page ▾**; Push off → **Move off this page**.
- "Show as client, picks" moves under More (Task 8).

- [ ] **Step 1: failing tests** (demo): `clicking a rail thumbnail selects that page`; `dragging a box on a dealt page makes it hand-made and moves the box` (page shows "Made by hand"; box left changed); `Back to automatic restores the dealt page`; `no visible text "Take over", "Pull on", "Push off", "Free", "Reshape", "Lock"` in the composer.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `node scripts/build-rooms-demo.mjs && node scripts/test-rooms-composer.mjs` and `test-rooms-deck-hand-edit.mjs` → `all passed`.
- [ ] **Step 5:** commit `feat(rooms): preview with a page rail; drag to edit a page by hand`.

### Task 7: Update form — stage, words, Loom, sketches, mood board, For you, files, More

**Files:**
- Create: `studio/tools/rooms/UpdateForm.tsx` (sections), `studio/tools/rooms/SketchDrop.tsx`, `studio/tools/rooms/MoodBoardPicker.tsx`, `studio/tools/rooms/ForYou.tsx`, `studio/tools/rooms/upload.ts` (shared upload queue, moved from `RoomsTool.tsx` `ItemsPane.upload`)
- Modify: `studio/tools/rooms/Composer.tsx` (left column = `UpdateForm`; `BlockList` behind **Rearrange**; Publish → Send), `studio/tools/rooms/BlockList.tsx` (shows only non-empty blocks + "Add ▾"; "Own page" → checkbox "Starts a new page"), `studio/tools/rooms/WordsPanel.tsx` ("Make this the room's order" → "Use this layout for future updates", rendered inside Rearrange)
- Test: create `scripts/test-rooms-screen.mjs` (demo, Playwright); add to `test-rooms-deck.yml`

**Interfaces:**
- `uploadQueue(files: File[], opts: {roomId: number; phaseId: number; kind: 'sketch' | 'image' | 'file'; updateId?: number; disclaimer: string; onProgress(done: number, total: number, name: string): void}): Promise<{failed: {name: string; error: string}[]}>` — sorted by filename (numeric), one at a time, continues past a failure and reports it; `sketch` uses `makeClientVersion` with the disclaimer (watermark), `image` uses it without watermark (pass `{disclaimer: '', watermark: false}`; add that option to `studio/lib/roomsWatermark.ts` if missing).
- Sections, top to bottom, each collapsing to one line when empty: **Stage** (select of room phases → PATCH `phase_id`), **Your words**, **Loom** (paste → item kind `loom` with `updateId`, sets `loom_item_id`), **Sketches** (`SketchDrop`: drop/choose, progress "12 of 40: name.jpg", grid of thumbnails with caption edit, remove, drag to reorder → `POST /updates/:id/items/order`; reorder disabled with a note when sent), **Mood board** (`MoodBoardPicker`: Are.na link field + Refresh, drop images (kind `image`, no `updateId`), pool = Are.na pieces + room `image` items + anything in earlier updates' `board_json`; click to pick/unpick, drag to order, **Show large** toggle, ≤3), **For you** (`ForYou`: add question, list with "They answered: Yes / No" → `POST /notes/:id/answer`), **Files** (final artwork, kind `file`), **More** (Date shown — placeholder "Filled in when you send"; What happens next; Show as client picks), **Rearrange**.
- Footer: draft → **Send to client** (heavy bottom edge); sent with held changes → **Send changes**; sent, none → "Sent Dec 10".

- [ ] **Step 1: failing tests** in `test-rooms-screen.mjs`: `dropping 40 sketches numbers them and shows them in the preview` (use 40 generated PNGs via canvas in the page); `a failed upload is named and the rest still land` (stub the 7th upload to 500); `a Loom link appears in the preview`; `picking two Are.na pieces and one dropped image shows them in order on the Mood board page`; `a fourth Show large is refused with a message`; `adding a question shows it under For you in the preview`; `logging "They answered: Yes" shows the question answered`; `Rearrange is closed by default and lists only blocks with content`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** build demo, run `test-rooms-screen.mjs` and `test-rooms-composer.mjs` → `all passed`.
- [ ] **Step 5:** commit `feat(rooms): one form for the update: stage, words, Loom, sketches, mood board, questions`.

### Task 8: Room screen — header, updates strip, drawer; old panes removed

**Files:**
- Create: `studio/tools/rooms/RoomScreen.tsx`, `studio/tools/rooms/Drawer.tsx` (People, What they said, Room details, Close / turn off)
- Modify: `studio/tools/RoomsTool.tsx` (replace `RoomEditor`, `PhasesPane`, `ItemsPane`, `NotesPane`, `UpdatesSection`, `PitchPicker`; keep `RoomsTool` list, `NewRoom` without the status select, `SettingsPanel` + setups from `WordsPanel`), `studio/tools/rooms/WordsPanel.tsx` (room-wide panel removed from the room; its stage list moves into Room details)
- Test: `scripts/test-rooms-screen.mjs`, `scripts/test-rooms-demo.mjs` (update selectors)

**Interfaces:**
- `RoomScreen({id, onFail, onChanged})`: loads `/rooms/:id` and `/rooms/:id/updates`; opens the latest draft, else the latest sent update, else creates one. Header: company, **Open as client** (Task 1's helper, new tab), **Copy link** (Task 9), status word only when closed/off. Strip: `Update 1 · Dec 3 · Update 2 · Dec 10 · Update 3 · draft` + **New update** (POST `/rooms/:id/updates` with `{}`). Body: `Composer` for the selected update. Bottom row: four collapsed drawer headers.
- **What they said:** one textarea, sources Text · Email · Call (one row, one selected, default Text), checkbox "This is a decision", **Save** → POST notes `{kind: decision ? 'decision' : 'note', source, body, updateId}`. List newest first with source and date. No Addressed / Outside scope buttons.
- **Room details:** company, note at the top, stages (rename, add, reorder, delete via existing phase routes), scope fields, review ask (checkbox; uses the Settings default link, per-room override field), turn-off date.
- **Close / turn off:** today's confirms.

- [ ] **Step 1: failing tests:** `opening a room lands in its draft update with no phase column`; `New update copies the stage and mood board`; `What they said saves a texted note with one click`; `Close room is in the bottom row, not the header`; `new room form has no status choice and opens on Update 1`.
- [ ] **Step 2:** FAIL. **Step 3:** implement; delete dead components. **Step 4:** demo tests `all passed`; `cd studio && npx tsc --noEmit` clean for touched files.
- [ ] **Step 5:** commit `feat(rooms): one screen per room`.

### Task 9: Send and links

**Files:**
- Modify: `studio/tools/rooms/RoomScreen.tsx`, `studio/tools/rooms/Composer.tsx`, `src/lib/rooms/store.ts`, `src/lib/rooms/adminRoutes.ts`
- Test: `scripts/test-rooms-admin.mjs`, `scripts/test-rooms-screen.mjs`

**Interfaces:**
- `relinkPerson(db: D1Like, personId: number): Promise<{link: string}>` — new token, old one stops working. Route `POST /people/:id/relink`.
- **Copy link**: one person → confirm "Make a new link for Jordan? Their old link stops working." → copies the new link, shows "Copied". Several → small menu of names. None → opens "Who is this for?".
- **Send to client** with no un-revoked person (preview person excluded) → "Who is this for?" (name, email optional) → adds person → shows link with **Copy** → then publishes. Otherwise publishes after confirm "Send Update 3 to Jordan?".

- [ ] **Step 1: failing tests:** admin `relink retires the old link` (old token → 404/invalid, new → 200); screen `first Send asks who it is for and shows the link`, `Copy link copies a working link` (clipboard read in Playwright with permissions).
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** all rooms tests `all passed`.
- [ ] **Step 5:** commit `feat(rooms): Send asks who it's for; Copy link always at hand`.

### Task 10: Walkthrough, docs, handoff

**Files:**
- Modify: `docs/rooms-setup.md` (new flow; migration `db/rooms-2026-12-09-one-screen.sql` to run on D1; `sanity deploy` from `studio/`), spec status line → "built"
- Create: `docs/superpowers/specs/rooms-one-screen-walkthrough/` screenshots (deviceScaleFactor 2)

- [ ] **Step 1:** On the demo, script and screenshot: new room → Update 1 with Loom + 40 sketches + mood board (2 Are.na + 1 dropped) + one question → Send (Who is this for?) → client desktop and phone (`devices['iPhone 13']`) → log a texted Yes → Update 2. Save to the folder above.
- [ ] **Step 2:** Look at every screenshot; write `walkthrough.md` in that folder listing each rough spot found (wording, spacing, anything unclear), fixed or not.
- [ ] **Step 3:** Run the whole rooms suite (all `scripts/test-rooms-*.mjs`, browser ones after `build-rooms-demo.mjs`); expect `all passed` everywhere.
- [ ] **Step 4:** Commit, push. Report to Chris: what changed, the plan-time deviations (Global Constraints), the rough-spot list, and the steps only he runs (D1 migration, `sanity deploy`, production deploy).
