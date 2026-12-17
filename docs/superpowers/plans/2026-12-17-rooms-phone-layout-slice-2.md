# Rooms phone layout, slice 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let Chris reshuffle and arrange layouts from a phone: the Layout controls in the Phone preview, a one-page-at-a-time Layout view for the 16:9 and 3:2 pages, and an Arrange sheet that moves and sizes boxes with buttons instead of dragging.

**Architecture:** Phone only (`useNarrow()`); desktop untouched. New plain-element parts in `studio/tools/rooms/` (`PhoneLayoutBar`, `PhonePageBar`, `ArrangeSheet`) are rendered by `Composer` in place of the desktop preview toolbar and page bar when narrow. Layout changes go through the existing pure functions (`deal`, `reshape`, `toggleLock`, `moveHandBox`, `resizeHandBox`, `setFree`, `pullBlock`, `pushBlock`, `movePage`) and `steer(layout)`; nothing in `src/lib/rooms/deck/` changes. `Preview` gains a `compact` prop (no page rail).

**Tech Stack:** React 19, plain HTML elements on the narrow path, Playwright (Chromium) against `dist-demo/rooms-demo.html`.

**Spec:** `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (section 6). Mockup sources: `docs/superpowers/specs/rooms-ux-mockups/LayoutPhone.dc.html` and `LayoutArrange.dc.html`. Slice 1 plan for conventions: `docs/superpowers/plans/2026-12-16-rooms-phone-shell-slice-1.md`.

## Global Constraints

- Everything in slice 1's Global Constraints holds: palette ink `#1a1a1a`, navy `#002885`, navy dark `#001c5e`, light gray `#f4f4f4`, white, alert `#a31515`; Inter Tight and Gothic A1 only; drawn SVG icons, no glyph characters; square corners; no transparency; no gray text; NO DOTS in copy; phone margins 12px, touch targets at least 44px, fields 16px; plain elements on the narrow path (no Sanity UI text fields, selects or checkboxes); every string from `studio/tools/rooms/ui/copy.ts`; desktop DOM, selectors and tests unchanged.
- After changing any Rooms tool file: `node scripts/build-rooms-admin.mjs` and commit `public/rooms-admin/`.
- Do not merge, deploy or open PRs unless Chris asks.
- Known behavior (verified in `steer.ts`): `deal()` (Shuffle all layouts) reseeds `phoneSeed`, so it changes what the client sees on a phone; `reshape()` (Try another layout), `toggleLock` and hand pages affect the desktop pages only (a hand page is not drawn on the client's phone).

## Review Focus

- Shuffle on a phone with a page kept (locked) or made by hand: those pages stay, as on desktop.
- Arrange on a dealt page: the first nudge takes the page over (becomes a hand page) exactly as the first drag does on desktop, and Back to automatic still restores it.
- A box nudged against the field edge or onto another box: it stops at the edge and the overlap rule of `hand.ts` applies, no error.
- An update with one page: Previous and Next are disabled with no crash; "only one layout" message still shown.
- Rotating past 700px with the Arrange sheet open: the sheet closes and the desktop layout takes over with no page error.
- A sent (published) update: layout changes still go through the existing "changes show only here until you send" path (dirty), and Send changes appears.

---

### Task 1: Layout controls in the Phone preview, with plain select and toggle parts

**Files:**
- Create: `studio/tools/rooms/ui/RSelect.tsx`, `studio/tools/rooms/PhoneLayoutBar.tsx`
- Modify: `studio/tools/rooms/ui/copy.ts` (add `layout` strings), `studio/tools/rooms/Composer.tsx` (narrow branch of the preview toolbar)
- Test: `scripts/test-rooms-phone-layout.mjs`

**Interfaces:**
- Produces: `RSelect(props: {label: string; value: string; options: {value: string; text: string}[]; onChange: (v: string) => void})` (plain `<select>`, 48px, 16px, 1px ink border, square, text from `options`); `PhoneLayoutBar(props: {phone: boolean; showGrid: boolean; lattice: 'six'|'rail'; inside: string; onLattice: (v) => void; onInside: (v: string) => void; onShuffle: () => void})` rendering Shuffle all layouts (primary RButton) and the Sets select, plus Grid when `showGrid`; `COPY.layout` keys `shuffle, grid, sets, gridSix, gridRail, setsDealt, setsGrid, setsCluster, setsGather, setsGatherL, setsGatherR, tryAnother, keep, kept, arrange, pageOf, previous, next, onlyOne`.

- [ ] **Step 1: Write the failing test** `scripts/test-rooms-phone-layout.mjs` (Playwright, 390x844 touch, same boot helpers as `test-rooms-phone-ui.mjs`; usage line `node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-layout.mjs`). Open a fresh draft, tap Preview (Phone format is the default). Assertions: `[data-phone-layout]` exists with a button named "Shuffle all layouts" and a select labelled "Sets"; there is no "Grid" select and no "Try another layout" in the Phone format; tapping Shuffle changes `JSON.parse(update.layout_json).phoneSeed` read through `GET /rooms/:id/updates`; choosing "Sets: grid" in the select saves `settings_json` with `inside` equal to `grid`; the page has no sideways scroll; no copy in the bar contains a dot-like character.
- [ ] **Step 2: Run it.** Expected: FAIL (no `[data-phone-layout]`).
- [ ] **Step 3: Implement** `RSelect`, `PhoneLayoutBar` and the `COPY.layout` strings (wording from today's labels: "Shuffle all layouts", "Grid: six columns", "Sets: dealt" and so on, no dots). In `Composer.tsx` render `PhoneLayoutBar` instead of the desktop `Select`s and Shuffle button when `narrow`; keep the desktop JSX byte-identical for `!narrow`.
- [ ] **Step 4: Run** the new test, `test-rooms-phone-ui.mjs`, `test-rooms-composer.mjs`, `test-rooms-screen.mjs`. Expected: pass.
- [ ] **Step 5: Commit** `rooms: layout controls in the phone preview`.

### Task 2: One page at a time in 16:9 and 3:2

**Files:**
- Create: `studio/tools/rooms/PhonePageBar.tsx`
- Modify: `studio/tools/rooms/Preview.tsx` (`compact?: boolean` prop: no rail column, the selected page at full width), `studio/tools/rooms/Composer.tsx`
- Test: extend `scripts/test-rooms-phone-layout.mjs`

**Interfaces:**
- Consumes: Task 1 parts and `COPY.layout`.
- Produces: `PhonePageBar(props: {at: number; count: number; kept: boolean; hand: boolean; onlyOne: boolean; canTry: boolean; onPrev: () => void; onNext: () => void; onTry: () => void; onKeep: () => void; onArrange: () => void; onBack: () => void})`: Previous and Next (48px, disabled at the ends), "Page N of M", Try another layout, Keep this layout (pressed look when `kept`, lock icon), Arrange this page by hand, and for a hand page "Made by hand" with Back to automatic.

- [ ] **Step 1: Extend the failing test.** In the 16:9 format: `[data-phone-pagebar]` shows "Page 1 of N"; Next advances to "Page 2 of N" and Previous returns; Previous is disabled on page 1 and Next on the last page; there is no `[data-rail-col]`; tapping Try another layout changes the saved `layout_json.pages` for that page key (or shows the "only one layout" text for a one-way page, read from `[data-only-one]`); tapping Keep this layout adds the page key to `layout_json.locks` and tapping again removes it; with one page both arrows are disabled and nothing throws (Review Focus 4). Expected on run: FAIL.
- [ ] **Step 2: Implement** `PhonePageBar` and `Preview compact`; in `Composer`, for `narrow && !phone` pass `compact` and render `PhonePageBar` in place of the desktop page bar, wired to the existing `at`, `setSel`, `tryAnother`, `toggleLock`, `locked`, `onlyOne`, `giveBackPage`. Desktop path unchanged.
- [ ] **Step 3: Run** the extended test plus the Task 1 suite list. Expected: pass.
- [ ] **Step 4: Commit** `rooms: one page at a time for the 16:9 and 3:2 layout on a phone`.

### Task 3: Arrange sheet (buttons instead of dragging)

**Files:**
- Create: `studio/tools/rooms/ArrangeSheet.tsx`, `studio/tools/rooms/arrangeSteps.ts` (pure)
- Modify: `studio/tools/rooms/Composer.tsx`, `studio/tools/rooms/ui/copy.ts`
- Test: `scripts/test-rooms-arrange.mjs` (pure, node), extend `scripts/test-rooms-phone-layout.mjs` (browser)

**Interfaces:**
- Produces (pure, `arrangeSteps.ts`): `type Dir = 'left' | 'right' | 'up' | 'down'`; `nudgeBox(h: HandPage, blocks: BlockSpec[], i: number, dir: Dir, lattice: LatticeName): HandPage` (one column step sideways, one module row step vertically, through `moveHandBox`); `sizeBox(h: HandPage, blocks: BlockSpec[], i: number, grow: boolean, lattice: LatticeName): HandPage` (one step wider and taller together, or smaller, through `resizeHandCorner` on the bottom-right corner, never below the minimum `hand.ts` allows). `ArrangeSheet(props: {hand: HandPage; blocks: BlockSpec[]; lattice: LatticeName; name: (blockId: string) => string; onChange: (h: HandPage) => void; onMovePage: (delta: -1 | 1) => void; canEarlier: boolean; canLater: boolean; onClose: () => void})`: full-screen sheet with the box chips ("On this page, tap one to select it"), a direction pad, Smaller and Bigger, Snap to grid (RoomsCheckbox), Move off this page, Page earlier and Page later, Done.

- [ ] **Step 1: Write the failing pure test** `scripts/test-rooms-arrange.mjs` (usage `node --experimental-strip-types scripts/test-rooms-arrange.mjs`): on a fixture hand page with two boxes (as in `scripts/test-rooms-deck-hand-edit.mjs`), `nudgeBox` right changes only that box's `x` by one lattice column and leaves `y, w, h`; `nudgeBox` left at `x: 0` returns an equal page (stops at the edge, no throw); `nudgeBox` down changes `y` by one module row; `sizeBox` grow increases `w` and `h`, shrink never goes below the minimum width and height `hand.ts` enforces; overlapping results follow `overlaps()` (never throws).
- [ ] **Step 2: Run it.** Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `arrangeSteps.ts` over `moveHandBox` and `resizeHandCorner` (signatures as in `src/lib/rooms/deck/hand.ts`). Run the pure test. Expected: pass.
- [ ] **Step 4: Extend the browser test** at 390px, 16:9 format on a dealt page: tapping "Arrange this page by hand" opens `[data-arrange]`; selecting the first chip then tapping the right arrow saves a hand page (`layout_json.hand` has one key) with that box's `x` larger by the column step; Back to automatic (outside the sheet, in the page bar) removes the hand page; Page later moves the page (the page order in `blocks_json` or `layout_json` changes as `movePage` returns); Snap to grid off then nudge moves by the raw amount; rotating to 1500px with the sheet open closes it and shows the desktop `[data-page-bar]` with no page error (Review Focus 5). Expected: FAIL.
- [ ] **Step 5: Implement `ArrangeSheet`** and wire it: opened from `PhonePageBar.onArrange`; changes call `steer(setHandPage(...))` exactly as the desktop `HandEditor` does (a dealt page is taken over on the first change via `takeOverPage`); Page earlier/later call `movePage` with the current `pages`, `blocks`, `layout` and apply its result. Plain elements, 48px buttons, icons from `ui/Icon`.
- [ ] **Step 6: Run** all new tests plus `test-rooms-deck-hand.mjs`, `test-rooms-deck-hand-edit.mjs`, `test-rooms-hand.mjs`, `test-rooms-phone-ui.mjs`, `test-rooms-composer.mjs`, `test-rooms-screen.mjs`. Expected: pass.
- [ ] **Step 7: Commit** `rooms: arrange a page with buttons on a phone`.

### Task 4: Rebuild, verify, record

**Files:**
- Modify: `public/rooms-admin/` (generated), `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (status)

- [ ] **Step 1: Rebuild** `node scripts/build-rooms-admin.mjs`; confirm a new `app.js?v=` hash.
- [ ] **Step 2: Run the full set** (each exit 0): `node --experimental-strip-types scripts/test-rooms-ui.mjs`, `node --experimental-strip-types scripts/test-rooms-arrange.mjs`, `scripts/test-rooms-phone-ui.mjs`, `scripts/test-rooms-phone-layout.mjs`, `test-rooms-composer.mjs`, `test-rooms-screen.mjs`, `test-rooms-blocks.mjs`, `test-rooms-hand.mjs`, `test-rooms-deck-hand.mjs`, `test-rooms-deck-hand-edit.mjs`, `test-rooms-admin.mjs`, `test-rooms-demo.mjs`.
- [ ] **Step 3: Screenshots** at 390 of the Phone-format Layout bar, a 16:9 page with the page bar, and the Arrange sheet; compare with boards 8 and 9.
- [ ] **Step 4: Update the spec** section 2 and section 6 (slice 2 built on the branch, unverified on iOS Safari, including touch dragging inside the preview iframe). Commit and push; do not merge or deploy.
