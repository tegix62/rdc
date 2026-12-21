# Pages, part 2: loose pieces — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In Pages, Shuffle takes the pieces Chris picks out of their rows and deals them loose on the grid, beside
narrow rows and never across an Edge to edge row; a loose piece dragged onto a row with room joins it; each deal
floats as a thumbnail; a row can be set to snap to the grid. The site draws a page with loose pieces through the
layout drawing it already has. A page with only rows is untouched.

**Architecture:** Read the design's "Part 2: how it is stored and drawn" first. Rows-only pages keep no `layoutSpec`.
The first Shuffle saves a `layoutSpec` whose boxes are the rows (at their real widths) plus the dealt pieces;
`dealForPost` with `fixed` (every unpicked box) does the dealing, unchanged. New pure code goes in `src/lib/builder/`
(tested in Node); the tool is `studio/tools/pages/`.

**Spec:** `docs/superpowers/specs/2026-12-21-pages-builder-design.md` (all of it). **The look and behaviour:**
`docs/superpowers/specs/pages-builder/R4-02.dc.html` (loose pieces beside a narrow row, Shuffle, joining a row, the
deals strip).

## Global Constraints

- Everything in part 1's Global Constraints (`docs/superpowers/plans/2026-12-21-pages-builder-part-1.md`) applies:
  look, words, drafts only, no merge or deploy, the finishing rule.
- **The dealer does not change:** `deal.ts`, `dealForPost.ts`, `lattices.ts`, `rng.ts`. The goldens pass unchanged and
  are never re-recorded.
- **Every page that exists today is drawn exactly as before.** Rows-only pages through `Sections.astro`; pages and posts
  that already have a `layoutSpec` through `LayoutPost` with identical HTML. Any site change is scoped so only boxes
  written by Pages (marked, below) are affected.
- Edge to edge keeps its plate-height cap (Chris, 21 Dec) and is a break: no box beside it or across it.
- New words allowed in this part: Shuffle, Select all, Deal, Snap to grid.

## Review Focus

1. A rows-only page never gets a `layoutSpec` from looking, picking or editing; only Shuffle (or Snap to grid with a
   loose piece on the page) writes one.
2. After Shuffle, every unpicked box is identical to the unit; nothing overlaps; nothing sits beside or across an Edge
   to edge row.
3. A picture picked out of a row and then joined back leaves the sections exactly as before (same keys, same order).
4. Existing layout pages (posts dealt in the Layout view) build to identical HTML.
5. On a phone a page with loose pieces stacks in section order.

---

### Task 1: Rows as boxes (pure), and the site drawing a row in a box

**Files:** Create `src/lib/builder/toLayout.ts`, `scripts/test-builder-layout.mjs`. Modify the layout drawing only if
needed (`src/components/LayoutPost.astro` and its CSS), scoped to boxes carrying `from: 'pages'`.

- `rowsToLayout(sections, latticeId): Layout`: one box per section in order, stacked as `stackLayout` does
  (`src/lib/layout/pageBody.ts`), except a media row's box is only as wide as its row (its centred width at the lattice
  width, rounded out to whole units; or its snapped columns if `snap: true` is on the section) and centred; an Edge
  to edge row's box is the full width. Each box carries `from: 'pages'` and is pinned to its section key. Passes
  `assertNoAssetRefs`.
- Check, in a real build: a case study given `rowsToLayout(...)` as its `layoutSpec` draws each media row inside its box
  at the sizes the media row rules give at that box width, and looks the same as without the layout (screenshot pair
  at 1512x900 and 390x844). If a row overflows or shrinks wrong inside a box, fix it in CSS for `from: 'pages'` boxes
  only.
- [ ] Failing test, implement, the screenshot check, commit `Pages: rows as boxes, drawn by the site as rows`.

### Task 2: Shuffle, Select all, and splitting a picture out of its row (pure + tool)

**Files:** Create `src/lib/builder/shuffle.ts`, extend `scripts/test-builder-layout.mjs`; modify
`studio/tools/pages/PageCanvas.tsx`, `PagesTool.tsx`, `Bar.tsx`, `scripts/test-pages-tool.mjs`.

- `shufflePicked(sections, layout | null, picked: {rowKey, itemKey?}[], latticeId, seed)`: returns `{sections, layout}`.
  A picked picture inside a row with more than one item is split into its own media row section right after its row
  (`moveItem` from `edit.ts`); then every box that is not picked is held (`fixed`) and `dealForPost` deals the picked
  ones. Boxes of Edge to edge rows are held and the dealt boxes never share their rows of units. With no `layout`,
  start from `rowsToLayout`.
- In the tool: shift-click picks more (one at a time on a phone); Shuffle is navy only with a pick, else off; Select
  all picks everything; Shuffle writes one patch (`sections` and `layoutSpec` together) and keeps the picks on the same
  pieces. Loose pieces draw at their boxes; rows at theirs; the grid behind.
- [ ] Failing tests (Review Focus 1, 2), implement, commit `Pages: Shuffle deals the pieces you pick`.

### Task 3: Dragging loose pieces, and joining a row

- Drag a loose piece: it moves on the grid, snapped to the lattice's columns and the baseline, never overlapping (pushed
  down to the first free spot), never beside or across an Edge to edge row.
- Drop on a row with room (outlined navy while over it): the picture goes back into that row's section (`moveItem`),
  its box is removed, the row's box re-sizes. Drop of a text piece onto a row: it joins as a text item.
- When the last loose piece joins a row, `layoutSpec` is cleared (the page is rows only again).
- [ ] Failing tests (Review Focus 3), implement, commit `Pages: drag loose pieces, and back into a row`.

### Task 4: The deals strip and Snap to grid

- The deals strip, floating bottom-left over the canvas (as R4-02): Deal, then a 60px thumbnail per deal of this
  session drawn from its boxes (pictures navy, text #c3cde8; never blank), the current one outlined navy; clicking one
  makes it the page (one Undo step). Session only.
- Snap to grid: a word in the bar of a picked row (pressed when on). On, the row's section gets `snap: true` (add the
  field to the media row schema, hidden from the form, boolean) and its box takes whole grid columns: edges on column
  lines, gaps in gutters, the media row rules still choosing its height. On a rows-only page Snap to grid only draws
  the row snapped in the tool; the site draws it snapped only once the page has a `layoutSpec`. Say this in the bar's
  `title` text.
- [ ] Failing tests, implement, commit `Pages: the deals strip, and Snap to grid`.

### Task 5: Check and report

- [ ] Run: `test-goldens`, `test-builder-rows`, `test-builder-edit`, `test-builder-layout`, `test-pages-tool`,
  `test-studio-lib`, `test-schema-shape`, `test-blocks`, `test-layout-view-pages`, `test-post-layout-view`,
  `cd studio && npm run build`.
- [ ] The dealer files are untouched against `origin/main`.
- [ ] Build `origin/main` and this branch; every `*.html` under `dist` identical with `/_astro/...` names replaced
  (the portfolio page shuffles per build: show two builds of main differ the same way).
- [ ] Screenshots at 1440x900: the tool after a Shuffle with a loose piece beside a narrow row, beside R4-02 at the same
  moment; and the built page with that `layoutSpec` at 1512x900 and 390x844. Put them in
  `docs/superpowers/specs/pages-builder/`.
- [ ] Add "Built (part 2)" to the design; commit and push; report once, in the three piles. Stop.

## Not in this part (part 2b, after Chris has used this)

Blog posts in Pages, and retiring the Layout view tab in Structure.
