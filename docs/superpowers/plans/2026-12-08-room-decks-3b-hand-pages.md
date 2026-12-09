# Room decks 3b: hand-made pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chris can take over any dealt desktop page in the composer preview, move and resize its boxes on the deck frame, pull blocks (or parts of them) onto it, and give it back; the client sees the hand page drawn by the same renderer, and overflow continues on a following page.

**Architecture:** A hand page is data in `layout_json.hand` (`{key: {after, boxes}}`), read by `compose()`: blocks and parts placed on hand pages leave the dealt flow, each hand page is inserted after its named block, and its boxes become `Placed` pieces through the dealer's own `need()` fitter, so the renderer is unchanged. Editing is pure functions over deck units that reuse `src/lib/layout/edit.ts` through `boxesLayout`; the composer overlays handles on the preview iframe. The phone ignores hand pages (it keeps listing blocks in running-order order).

**Tech Stack:** TypeScript run directly by Node (`.ts` imports), Astro, Cloudflare D1, Sanity Studio (`@sanity/ui`), Playwright (Chromium locally; Firefox and WebKit in CI).

**Spec:** `docs/superpowers/specs/2026-12-08-room-decks-blocks-design.md` §4 (hand-made pages), §5 (setups), §8 (`layout_json` gains `hand`), §9 (3b). Mockup D (hand page) was approved on 8 Dec; Chris said "Excellent. Proceed."

## Global Constraints

- Frame is 62 × 35 units; the field is 58 × 28 at x=2, y=5, three module rows; boxes are stored in field units (x from the left margin, y from the top of the field), as `pageBoxes` reads them.
- Snapping: position snaps (size kept) when dragging the middle; the dragged edge snaps when resizing; lattice columns (Six / Rail) and module rows and the half-unit baseline. One **Free** toggle per page turns snapping off.
- Text never overlaps text. Pictures may overlap and are marked.
- Nothing blocks Publish. Text that overflows its box continues on a page dealt right after, and the box is marked "continues". Sketches that do not fit continue the same way. A text box taller than its text shrinks to the text, to the baseline below its last line.
- A hand page has a stable key `h<id>` (short, unique in the update) and sits `after` a block id of the update's running order, or `null` for the start. It moves with that block when Chris reorders.
- Deal / Reshape / Lock act only on dealt pages. Hand pages are never in `layout.locks`.
- With no `hand` in the layout, output is byte-identical to today (goldens).
- The phone is untouched by hand pages (spec non-goals): a block on a hand page still appears on the phone where the running order lists it.
- Client copy stays plain: "Take over", "Give back", "continues", "Free" are Chris's tool words, never client words.
- Unreadable `hand` data is dropped on read (the page deals normally); on write it is refused with a reason.

## Review Focus

1. **A layout without `hand` changes nothing** (pages, keys, goldens, phone). Pinned in Task 1 and Task 2 with the goldens.
2. **A block on a hand page also appears in the dealt flow** (twice on the client's page) or **vanishes** (on neither). Pinned in Task 2.
3. **Reordering the running order orphans a hand page** (its `after` block removed or moved): it must stay with its block, and if the block is deleted the page falls back to the start rather than disappearing with its content. Pinned in Task 2.
4. **Overflow on a hand page loses text** (the box shows the first part, nothing continues) or **leaves an empty continuation page**. Pinned in Task 2.
5. **Take over then Give back changes the dealt look** of the page, or of the pages around it. Pinned in Task 3.

---

### Task 1: The `hand` data

**Files:**
- Modify: `src/lib/rooms/deckData.ts` (Layout type gains `hand?`, `checkLayout` reads and writes it), `src/lib/rooms/deck/types.ts` (`HandPage`, `HandBox`)
- Test: `scripts/test-rooms-deckdata.mjs` (additions)

**Interfaces:**
- Produces:
  - `type HandBox = {block: string; part?: [number, number]; x: number; y: number; w: number; h: number}` (block is a block id; `part` is a half-open range of paragraphs for text blocks, of sketches for a set; omitted means the whole block).
  - `type HandPage = {after: string | null; boxes: HandBox[]; free?: boolean}`.
  - `Layout.hand?: Record<string, HandPage>`, keys matching `/^h[0-9a-z]{1,8}$/`.
  - `validateLayout` accepts and normalises `hand`; `parseLayout` drops an invalid `hand` but keeps the rest of the layout.

- [ ] **Step 1: Write the failing test.** A layout with one valid hand page round-trips through `validateLayout`; refused with a reason: a key that is not `h…`, `after` not a string or null, a box with a negative or non-integer-half-unit coordinate, `w` or `h` under 1, a box past the field (x + w > 58 or y + h > 28), more than 12 boxes on a page, more than 12 hand pages, a `part` whose range is empty or reversed; `parseLayout` of a layout with a bad `hand` returns the layout with `hand` undefined; a layout with no `hand` serialises exactly as before (key order unchanged).
- [ ] **Step 2: Run** `node scripts/test-rooms-deckdata.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the types and the checks in `checkLayout`; coordinates are multiples of 0.5.
- [ ] **Step 4: Run it again.** Expected: all passed, plus `node scripts/test-goldens.mjs` all passed.
- [ ] **Step 5: Commit** `feat(rooms): hand pages in the layout data`.

### Task 2: The dealer deals hand pages

**Files:**
- Modify: `src/lib/rooms/deck/compose.ts` (read `layout.hand`; remove placed blocks and parts from the flow; insert hand pages after their block; overflow continues), `src/lib/rooms/deck/types.ts` (`Page.hand?: string`, `Placed.continues?: boolean`)
- Test: `scripts/test-rooms-deck-hand.mjs` (new; add to `.github/workflows/build-check.yml` next to the other deck node tests)

**Interfaces:**
- Consumes: `HandPage`, `HandBox`, `Layout.hand` (Task 1); `need(e, R, c)` and the `Entry` / `Placed` shapes in `compose.ts`.
- Produces: `compose()` returns, for a layout with `hand`, a page per hand page with `type: 'page'`, `key: '<n>:<hand key>'`, `hand: '<hand key>'`, and `lay` holding one `Placed` per box (its region the box in frame units, `fit` from `need`). A box whose content does not fit sets `continues: true` on its `Placed`, and the remainder is dealt on the pages that follow as an ordinary piece with `from` / `para` / `take` set to the remainder. A text box taller than its text has its `R.h` reduced to the text, ending on the baseline below the last line.

- [ ] **Step 1: Write the failing test** (fixtures as in `test-rooms-deck-blocks.mjs`): a words block placed whole on a hand page after `set` — the dealt pages contain no `words` piece and the hand page contains exactly one, once (Focus 2); a part (`part: [1, 2]`) of the words on a hand page leaves paragraphs 0 and 2.. in the dealt flow, each once; a set box with `part: [0, 6]` shows six sketches and the rest continue on the next page, none lost or repeated (all tiles appear exactly once across the update); text too long for a small box sets `continues` and the next page carries the remainder, and no page is empty (Focus 4); a short text in a tall box returns a box no taller than its text; reorder: moving the block named by `after` moves the hand page with it, and deleting that block puts the page at the start (Focus 3); `hand: {}` and a missing `hand` deal byte-identically to today (Focus 1); Deal reseeds dealt pages and leaves hand pages as they are; hand page keys never appear in `layout.locks`.
- [ ] **Step 2: Run** `node scripts/test-rooms-deck-hand.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** in `compose()`: before dealing, build the set of (block, part) taken by hand pages; make `packParas`, `packDecisions` and the set entry skip them; after the block named by `after` is dealt (or at the start), emit the hand page. Fit each box through `need()`; on a miss, shrink or continue as above. Use the dealt page's seed machinery only for the continuation pages.
- [ ] **Step 4: Run it, then** `node scripts/test-rooms-deck-compose.mjs`, `test-rooms-deck-blocks.mjs`, `test-rooms-deck-render.mjs`, `test-rooms-deck-stress.mjs` and `test-goldens.mjs`. Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): the dealer deals hand pages`.

### Task 3: Editing rules on the deck frame (pure)

**Files:**
- Create: `src/lib/rooms/deck/hand.ts`
- Test: `scripts/test-rooms-deck-hand-edit.mjs` (new; add to `build-check.yml`)

**Interfaces:**
- Consumes: `pageBoxes`, `boxesLayout` (`boxes.ts`); `moveBox`, `resizeBox`, `resizeCorner` (`src/lib/layout/edit.ts`); `LATTICES` (`grid.ts`); `HandPage`, `HandBox` (Task 1).
- Produces:
  - `takeOver(page: Page, after: string | null, lattice: LatticeName): HandPage`: the dealt page's pieces as boxes (each `block` is the block id the piece came from; `part` set where the piece holds a range).
  - `moveHandBox(h: HandPage, i: number, dx: number, dy: number, lattice: LatticeName): HandPage`; `resizeHandBox(h, i, edge, d, lattice)`; `resizeHandCorner(h, i, corner, dx, dy, lattice)`: through `edit.ts`, honouring `h.free`; text boxes never end overlapping a text box (the move or resize is refused, the page returned unchanged), pictures may overlap.
  - `pullBlock(h, blockId, part?, at?)` puts a block (or part) on the page as a new box in free space; `pushBlock(h, i)` removes box `i`; `setFree(h, on)`.
  - `overlaps(h): number[]` the indices of picture boxes lying over another box, for the "marked" outline.

- [ ] **Step 1: Write the failing test:** `takeOver` of a dealt page gives boxes that, drawn through Task 2, reproduce that page's pieces (same regions) so Take over then Give back, which deletes the hand page, leaves the dealt page untouched (Focus 5); a drag snaps position to the lattice columns and module rows (size kept) and Free moves by the raw amount; an edge resize snaps only that edge; a text-over-text move returns the page unchanged; a picture over text is allowed and listed by `overlaps`; `pullBlock` of a block already on the page is refused (returns the page unchanged); `pushBlock` leaves the others in place; all results stay inside the field.
- [ ] **Step 2: Run.** Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `hand.ts`; convert between hand boxes and `edit.ts` boxes with `boxesLayout`'s shapes, then back.
- [ ] **Step 4: Run it again.** Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): editing a hand page`.

### Task 4: Take over in the composer (browser)

**Files:**
- Create: `studio/tools/rooms/HandEditor.tsx`
- Modify: `studio/tools/rooms/Composer.tsx`, `studio/tools/rooms/Preview.tsx` (an overlay layer above the page being edited), `src/lib/rooms/deck/steer.ts` (`takeOverPage`, `giveBackPage` helpers returning the new `Layout`)
- Test: `scripts/test-rooms-hand.mjs` (new; add to `.github/workflows/test-rooms-deck.yml`; Chromium locally, Firefox and WebKit in CI)

**Interfaces:**
- Consumes: Tasks 1–3; the composer's `commit({layout})`.
- Produces: per dealt page in the page-controls row a **Take over** button; on a hand page: **Give back**, **Free** toggle, an "On this page" list of its boxes each with Push off, and "Pull on" for any block not on it (a menu of blocks and, for words and sketch sets, "a part…"). On the preview the hand page shows its boxes with handles (middle drags move, edges resize, corners resize); picture overlaps are outlined; a box that continues is marked "continues". The page's position after a block follows the running order. Saving is the composer's normal path (draft on blur or click, a published update waits for "Publish changes").

- [ ] **Step 1: Write the failing browser test** on the demo, as in `test-rooms-composer.mjs`: open a draft, Take over page 2, a hand page appears in the saved `layout_json.hand` with its boxes equal to what was drawn; drag one box, the saved box moved by a whole lattice step; turn Free on and drag, it moved by the raw amount; drag a text box over another, nothing changes; push a block off and pull it back; resize a text box shorter than its text, "continues" shows and the preview has one more page; reorder the block it follows in the list, the hand page moves with it; Give back, the page deals as before and `hand` is gone; Take over then reload the demo's view of the client room (switch to the client), the client page draws the hand page and the phone does not.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement** the editor and the wiring.
- [ ] **Step 4: Run it, then** `test-rooms-composer.mjs`, `test-rooms-words.mjs`, `test-rooms-deck-browser.mjs`, `test-rooms-baseline.mjs` (the hand page's text sits on the baseline like any other), `test-rooms-demo.mjs`, `test-goldens.mjs`. Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): take over a page, give it back`.

### Task 5: Hand pages in setups

**Files:**
- Modify: `src/lib/rooms/deck/blocks.ts` (`Setup` gains `hand?: Record<string, HandPage>`; `validateSetups` checks it and strips client text as for notes), `studio/tools/rooms/Composer.tsx` ("Save as setup" keeps the hand pages' positions), `studio/tools/rooms/WordsPanel.tsx`
- Test: `scripts/test-rooms-blocks.mjs` (additions), `scripts/test-rooms-hand.mjs` (additions)

**Interfaces:**
- Consumes: Task 1 (`HandPage`).
- Produces: a setup with hand pages starts a new update with them; hand boxes reference blocks by id, and a hand page whose block is missing in the update is dropped on read (Task 2's fallback).

- [ ] **Step 1: Write the failing tests:** `validateSetups` round-trips a setup with a hand page and refuses a bad one; a new update started from it has `layout_json.hand` and deals the hand page; a setup holds positions only (no sketches, no words).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the validation, "Save as setup" and the start-from path (`createUpdate` copies the setup's `hand` into the new update's layout).
- [ ] **Step 4: Run it, then the suites listed in Task 4 step 4.** Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): setups keep hand pages`.

### Task 6: Three-engine run and wiring

**Files:**
- Modify: `.github/workflows/test-rooms-deck.yml` (run `test-rooms-hand.mjs` and `test-rooms-composer.mjs` in all three engines where the test allows), `scripts/test-rooms-deck-browser.mjs` (a case with a hand page: pieces never overlap, the baseline holds)

- [ ] **Step 1: Add** a hand page case to the deck browser test; **Step 2: run** it locally in Chromium (Expected: all passed); **Step 3: commit** `ci(rooms): hand pages in the three-engine runs`.

---

## Self-review

- Spec coverage: Take over / Give back (Task 4), snapping and overlap rules (Task 3), boxes of a block or part (Tasks 1–3), stable key and `after` (Tasks 1–2), Deal/Reshape/Lock only on dealt pages (Task 2), overflow continues and shrink (Task 2), storage shape (Task 1), same renderer (Task 2, the renderer is untouched), setups with hand pages (Task 5), three engines (Task 6).
- Left out on purpose: phone hand control (spec non-goal), the column-bands toggle (Columns shown), deal-from-a-real-post (queued separately).
