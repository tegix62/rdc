# Room decks 3a: blocks, running order, composer A — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chris builds each room update from blocks (what is said, in what words, how many, in what order, and where pages break), previews it live in the Rooms tool, and publishes. Phases can be added, removed and reordered. Hand-made pages are 3b, not here.

**Architecture:** A block list (`BlockSpec[]`) replaces the fixed piece order in the dealer. With no list the dealer behaves exactly as today (the goldens stay identical), and a list written from the default order for a room's status deals the same pages as no list. Block wording overrides the room's labels for that block's own fields, so render keeps reading `ctx.labels` and stays one code path for preview and client. Order lives per room (`rooms.order_json`, copied from the template) and per update (`room_updates.blocks_json`, filled at creation, kept at publish). The composer is the mockup Chris approved (form left, preview right).

**Tech Stack:** TypeScript (pure deck module run by Node, explicit `.ts` imports), Cloudflare Pages Functions + D1, Sanity Studio (React), node test scripts with `checker()`, Playwright on the rooms demo.

**Spec:** `docs/superpowers/specs/2026-12-08-room-decks-blocks-design.md` (§1 blocks, §2 wording, §3 running order, §5 setups, §6 phases, §7 composer, §8 data). Mockups sent 8 Dec (A block list, B open block with Suggestions, C Words panel).

## Global Constraints

- Private room material never goes to the public Sanity dataset or the static build; the composer talks only to `/api/rooms-admin` (behind Cloudflare Access).
- Tool UI: hard edges, 1px boxes, opaque 1px selection, no transparency, no hairlines, no pills, compact; heavy bottom edge only on Publish. Use `studio/tools/ui.tsx`.
- The preview draws with the exact client code (`src/lib/rooms/deck/`, `src/styles/room.css`): no second renderer.
- Client copy is "dummy simple". Counts show as named chips in the tool (`number`, `total`, `page`), stored as `{n}`, `{total}`, `{i}`.
- A block with nothing to show is skipped quietly; the tool marks it "empty, not shown".
- Published updates keep their own `blocks_json`: changing the room's order never changes what a client already sees.
- Goldens (`scripts/test-goldens.mjs`) must stay identical for every no-list case.
- No model identifiers in commits or repo text. Never push to `main`. Commit trailer per session reminder.

## Decisions Chris left to me (ledgered)

- "Own page" switch stays on every block row (he approved the mockup).
- The word **Lock** keeps both meanings for now (page look in rooms, box in Layouts); revisit if he raises it.
- Column bands in hand editing are 3b; shown by a "Columns shown" toggle.

## Suggested wording (for Chris to approve; only the first of each is seeded until he does)

First is today's default. Alternatives are plain-spoken; `{n}` stays a chip.

| Field | Alternatives |
|---|---|
| questionsOne | One thing to decide · I need an answer on one thing |
| questionsMany | A few things to decide · I need answers on these |
| yes / no | Yes, go ahead · No, not that |
| youSaidYes / youSaidNo | Got it: yes. · Yes, noted. / Got it: no. · No, noted. |
| change | Change my answer |
| youAsked | Changes you asked for · Your requests |
| agreed | Decided so far · What we settled |
| whereWeAre | Where things stand · The steps so far |
| done / now | Finished / Working on this |
| next | What comes next · Next steps |
| youPicked | {n} picked · Your picks: {n} |
| tapToEnlarge | Tap a sketch to enlarge it. · Tap to look closer. |
| startHere | Watch this first. · Press play first. |
| pick / picked | Choose · I like this / Chosen · Liked |
| menu / close | Pages / Back |
| files / downloadAll | Files for you · Everything to download / Download all |
| review / refer | Write a review / Know someone who needs this? |

## Review Focus

1. **A room with no block list changes at all** (pages, phone order, phone variants): must be byte-identical to today. Pinned in Task 2 with the goldens.
2. **The default list for a status deals the same pages as no list** (active and closed, with and without video, quote, files, ask). Pinned in Task 2.
3. **A published update changes after the room's order or wording is edited.** Pinned in Task 4.
4. **A block's wording leaks into another block of another type** (a "Yes" rewritten in Questions changing a button elsewhere). Pinned in Task 3.
5. **Removing the only block that holds content** (the questions block while questions exist) silently drops client content: the tool warns "questions will not be shown", and the dealer shows nothing for it. Pinned in Tasks 2 and 6.

---

### Task 1: The block model (pure)

**Files:**
- Create: `src/lib/rooms/deck/blocks.ts`, `src/lib/rooms/deck/suggestions.ts`
- Test: `scripts/test-rooms-blocks.mjs`

**Interfaces:**
- Produces (`blocks.ts`):
  - `type BlockType = 'cover'|'words'|'note'|'video'|'set'|'quote'|'media'|'questions'|'asked'|'agreed'|'progress'|'next'|'files'|'ask'|'newpage'`
  - `type BlockSpec = {id: string; type: BlockType; own?: boolean; words?: Partial<Record<LabelKey,string>>; heading?: string; text?: string}` (`heading`/`text` only for `note`)
  - `WORDING: Record<BlockType, LabelKey[]>`: the label keys a block of that type can reword (spec §1 table; `questions`: questionsOne, questionsMany, yes, no, youSaidYes, youSaidNo, change; `asked`: youAsked; `agreed`: agreed; `progress`: whereWeAre, stepOf, done, now; `next`: next; `set`: tapToEnlarge; `video`: startHere; `files`: files, downloadAll; `ask`: review, refer; the rest none).
  - `defaultOrder(status: 'pitch'|'active'|'closed'): BlockSpec[]`: active = cover, video, words, set, media, quote, questions, asked, agreed, files, ask, progress, next; closed = cover, files, video, words, set, media, quote, questions, asked, agreed, progress, next, ask (ids `b1`… in order).
  - `validateBlocks(json: string): string` (normalised JSON, or throws with the reason): array of at most 60; unknown type, duplicate id, text over 2000 chars, wording key not in `WORDING[type]`, or wording over `LABEL_MAX` is refused.
  - `parseBlocks(json: string | null | undefined): BlockSpec[] | null`: `null` for empty, malformed, or `[]`; bad entries are dropped.
  - `labelsFor(base: Record<LabelKey,string>, blocks: BlockSpec[] | null, type: BlockType, index = 0): Record<LabelKey,string>`: `base` with the wording of the `index`-th block of that type laid over it (empty wording ignored).
- Produces (`suggestions.ts`): `SUGGESTIONS: Partial<Record<LabelKey, string[]>>`: for each key in any `WORDING` list, `[DEFAULT_LABELS[key]]` now (alternatives are added after Chris approves the table above); `suggestionsFor(key: LabelKey, saved: Record<string,string[]> | null): string[]`: seeded first, then saved ones, no duplicates.

- [ ] **Step 1: Write the failing test.** `defaultOrder('active')` ids are `b1..b13` in the order above and every type is valid; `defaultOrder('closed')` puts files second and ask last; `validateBlocks` round-trips a list and refuses each case named above; `parseBlocks('')`, `('[]')`, `('{')` are `null`; `labelsFor` changes only the keys of that block type (`questions` wording `yes: 'Yes, go ahead'` leaves `agreed` and `done` untouched, Review Focus 4) and `index` picks the second of two note-less same-type blocks; every `WORDING` key exists in `DEFAULT_LABELS`; `suggestionsFor('yes', {yes: ['Yep', 'Yes']})` is `['Yes', 'Yep']`.
- [ ] **Step 2: Run** `node scripts/test-rooms-blocks.mjs`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement** both modules (pure; imports `DEFAULT_LABELS`, `LABEL_MAX`, `LabelKey` from `../deckData.ts`).
- [ ] **Step 4: Run it again.** Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): the block model and suggested wording`.

### Task 2: The dealer follows the running order

**Files:**
- Modify: `src/lib/rooms/deck/compose.ts`, `src/lib/rooms/deck/phone.ts`, `src/lib/rooms/deck/types.ts` (`DeckUpdate.blocks: BlockSpec[] | null`, `PieceKind` gains `'note'`, `Page`/`Placed` carry a note's `block` id), `src/lib/rooms/deck/fromView.ts`
- Test: `scripts/test-rooms-deck-compose.mjs` (additions), `scripts/test-goldens.mjs` (unchanged, must pass)

**Interfaces:**
- Consumes: `BlockSpec`, `defaultOrder` (Task 1).
- Produces: `compose(u, room, settings, layout, opts)` and `phoneOrder(...)` read `u.blocks`. `null` runs today's code path untouched. A list deals pieces in list order: `cover` (only first, always first), `words` (all parts), `note` (one piece per note block, `heading` + `text`, a words piece shape), `video`, `set`, `media` (the media row, after the set, only if the block is present), `quote`, `questions` / `asked` / `agreed` (the decisions pieces, filtered by group, each packed as today), `progress`, `next`, `files`, `ask`. `newpage` ends the current page: nothing after it shares a page with what came before. `own: true` on a block puts it alone on its page. A block whose content is empty adds nothing. Blocks in the list are the only ones dealt: a questions block removed means questions are not shown.

- [ ] **Step 1: Write the failing tests** (add to the compose test; helper `withBlocks(u, blocks)`):
  - `compose` with `blocks: defaultOrder('active')` returns pages deep-equal to `compose` with `blocks: null`, for the demo's Halfmoon and Gristmill (closed, `defaultOrder('closed')`), across seeds 1–12, both lattices, with and without video, quote, files, ask (Review Focus 2). Same for `phoneOrder`.
  - reversed order (`next` before `cover`'s successors) deals `next` on an earlier page than `words`.
  - a `newpage` block between `words` and `video`: no page holds both; `own: true` on `video`: its page holds only the video.
  - two `note` blocks: both pieces appear once each, in order, with their text; a note longer than a page continues on the next page (parts as `wordParts` does).
  - a `questions` block removed while the update has questions: no page holds a decisions piece with questions (Review Focus 5); `asked` and `agreed` still show.
  - an empty `files` block (no files) adds nothing and does not create an empty page.
- [ ] **Step 2: Run** `node scripts/test-rooms-deck-compose.mjs`. Expected: new checks FAIL.
- [ ] **Step 3: Implement.** Build `entries` from the list in `compose` (keep the `null` branch as is); `own` and `newpage` as hard page ends in the packing loop (a piece with `own` is placed alone; `pending` is cut at each `newpage`); `need()` handles `note` as `words` does.
- [ ] **Step 4: Run** the compose test, `node scripts/test-goldens.mjs`, `node scripts/test-rooms-deck-render.mjs`. Expected: all passed, goldens unchanged.
- [ ] **Step 5: Commit** `feat(rooms): the dealer follows the running order`.

### Task 3: Render with block wording and notes

**Files:**
- Modify: `src/lib/rooms/deck/render.ts`, `src/lib/rooms/deck/phone.ts` (note variant), `src/lib/rooms/deck/fromView.ts` (`previewCtx` passes blocks)
- Test: `scripts/test-rooms-deck-render.mjs` (additions)

**Interfaces:**
- Consumes: `labelsFor`, `BlockSpec` (Task 1); pages carrying a `block` id (Task 2).
- Produces: each decisions, progress, next, video, set, files and ask piece is drawn with `labelsFor(ctx.labels, u.blocks, type, index)`; a `note` piece draws `<h3 class="h">heading</h3>` plus paragraphs (escaped); chrome words keep reading `ctx.labels`.

- [ ] **Step 1: Write the failing tests:** wording `yes: 'Yes, go ahead'` on the questions block shows in the Yes button and nowhere else (the strip's "Picked", the Done label are unchanged, Review Focus 4); `agreed` heading override shows only on the agreed piece; a note's heading and text render escaped (`<script>` text shows as text); with `blocks: null` the markup is identical to today's (golden).
- [ ] **Step 2: Run** `node scripts/test-rooms-deck-render.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** a per-piece `labels` pick in `renderPages` / `renderPhone`.
- [ ] **Step 4: Run** render test and goldens. Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): block wording and notes in the drawing`.

### Task 4: Data, routes and the view

**Files:**
- Create: `db/rooms-2026-12-08-blocks.sql`
- Modify: `db/rooms.sql`, `src/lib/rooms/store.ts` (`UPDATE_EDITABLE` gains `blocks_json`; `createUpdate` fills it; room and template order, setups, suggestions; phase removal), `src/lib/rooms/adminRoutes.ts`, `src/lib/rooms/view.ts`, `src/lib/rooms/deck/fromView.ts` (`View.updates[].blocks`, `View.chrome`)
- Test: `scripts/test-rooms-admin.mjs`, `scripts/test-rooms-client.mjs`, `scripts/test-rooms-view.mjs` (additions)

**Interfaces:**
- Produces columns: `rooms.order_json`, `room_templates.order_json`, `room_templates.setups_json`, `room_templates.suggestions_json`, `room_updates.blocks_json` (all `TEXT NOT NULL DEFAULT ''` or `'{}'`; empty = none). `createUpdate` writes the room's `order_json` (else `defaultOrder(room.status)`) into the new update's `blocks_json`.
- Routes (admin, `/api/rooms-admin`): `PUT /rooms/:id` accepts `order_json` (validated by `validateBlocks`); `PUT /updates/:id` accepts `blocks_json`; `GET/PUT /templates/:name/setups`; `GET/PUT /templates/:name/suggestions`; `DELETE /phases/:id` (only a phase no update uses, else 400 `"A phase an update uses cannot be removed."`).
- `roomView` adds per update `blocks` (the update's own, else null) and the room's chrome wording is unchanged (`labels`), still whitelisting fields.

- [ ] **Step 1: Write the failing tests:** new update gets the room's order (and the default when the room has none); an update's `blocks_json` survives a later `order_json` edit (Review Focus 3, and the client view of a published update shows its own blocks); invalid blocks refused with a reason; setups and suggestions round-trip; deleting a used phase is a 400; a draft's blocks never reach the client view (leak guard).
- [ ] **Step 2: Run** the three tests. Expected: new checks FAIL.
- [ ] **Step 3: Implement** the migration (idempotent comments as in `rooms-2026-12-08-decks.sql`), `db/rooms.sql` columns, store, routes, view.
- [ ] **Step 4: Run** them, plus `node scripts/test-rooms-demo.mjs`. Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): running order, setups and suggestions in the data`.

### Task 5: The composer (form left, preview right)

**Files:**
- Create: `studio/tools/rooms/Composer.tsx`, `studio/tools/rooms/BlockList.tsx`, `studio/tools/rooms/WordingField.tsx`
- Modify: `studio/tools/RoomsTool.tsx` (opens the composer from "New update" and from a draft), `scripts/test-rooms-studio.mjs` (or the existing browser check for the tool)
- Test: browser test on the demo (`test-rooms-demo` flow) for the composer

**Interfaces:**
- Consumes: Tasks 1–4; stage 3's preview route, `deal`/`reshape`/`toggleLock`, `previewCtx`.
- Produces: the mockup's A and B: update header (phase, date, "Start from" setup), the running order list (drag handle, name, summary, "Own page" switch, "empty, not shown" tag), Add block menu, Save as setup, Make this the room's order, open-in-place block with content fields and `WordingField` (current text, Suggestions menu, "Save my wording as a suggestion", chips for counts); right column the live preview (desktop pages stacked, phone column), Deal / Reshape / Lock / Lines, show as client with N picks; Publish with heavy bottom edge at the foot. Drafts save on blur; a published update waits for "Publish changes". Removing a block that holds content shows "questions will not be shown" before it applies (Review Focus 5).

- [ ] **Step 1: Write the failing browser test** on the demo: open a draft, the list shows its blocks; drag the last block first, the preview's first page changes; add a note block, type a heading and text, it appears in the preview; reword Yes via a suggestion and the preview button changes; turn "Own page" on, the page count rises; leave the update mid-typing, reopen: the words are kept.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement** the three components and wire them in.
- [ ] **Step 4: Run it, then the rooms browser and baseline tests.** Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): the composer`.

### Task 6: The Words panel, setups, phases

**Files:**
- Create: `studio/tools/rooms/WordsPanel.tsx`
- Modify: `studio/tools/RoomsTool.tsx`
- Test: browser test on the demo

**Interfaces:**
- Produces the mockup's C: the room running order (same list as the composer), Setups (list; the room order is always one; New setup; edit; Save as setup from an update), Phases (add, remove, reorder, rename), Chrome words (one group of fields with Suggestions), Look (existing deck settings, unchanged). New update's "Start from" offers the room order and each setup.

- [ ] **Step 1: Write the failing browser test:** reorder the room order, create a new update: it starts in that order; save a setup from an update, a second update starts from it; add a phase, remove an unused phase; removing a used phase shows the reason; reword "Menu" as a chrome word and the client page shows it.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it and the full rooms suites.** Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): the Words panel, setups and phases`.
