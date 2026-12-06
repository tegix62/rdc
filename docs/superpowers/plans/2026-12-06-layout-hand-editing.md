# Layout Hand Editing (plan 2, slice one) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the Layouts tool's working pane, a dealt layout can be edited by hand: drag a box to move it, drag an edge to resize it, with snapping to the lattice lines and one Free toggle. Keep saves the edited layout.

**Architecture:** A pure module `src/lib/layout/edit.ts` (`moveBox`, `resizeBox`) turns a drag, in lattice units, into a new `Layout` (never mutating the old one). The model keeps edits beside the wall; the tool adds pointer handling over the rendered layout. Same lattice, snapping and collision rules as the dealer.

**Tech Stack:** As plan 1 (TypeScript, esbuild-bundled Node tests, Playwright smoke test, React in Studio).

**Spec:** `docs/superpowers/specs/2026-12-06-layout-tool-design.md` (Snapping, Decided by Chris). Builds on `docs/superpowers/plans/2026-12-06-layout-exploration-core.md`, already built.

## Decided by Chris for this slice

- Boxes **snap** by default. No per-box lock levels now: one **Free** toggle turns snapping off for the whole layout (per-box locks come later).
- Editing happens **in the working pane**, not in a separate canvas. Any dealt layout is editable; Keep saves the edited version.
- The middle of a box **moves** it (position snaps, size kept); an **edge** resizes it (only that edge snaps).
- **Text never overlaps text** (the box stops at the edge). **Pictures may overlap pictures** and are marked OFF, as the dealer does.
- Not in this slice: add or remove boxes, Own type styles editor, reference underlay, frames and breakpoints, flow regions, lattice editor, reopening a kept layout for editing.

## Global Constraints

Plan 1's still hold, verbatim:

- No AI hand in the design: the tool never moves, scores or ranks anything for him. A drag does exactly what the hand and the snap rule say.
- Interface: hard square edges, 1px rules and boxes, opaque 1px selection or inverted fill, compact, no rounded pills. **No transparency anywhere** (no opacity, rgba, alpha, transparent). Solid ink `#1a1a1a` and flat grey `#b8b8b8` only.
- Private client material never in the public Sanity dataset; saved layouts hold boxes only, no asset ids (`assertNoAssetRefs`).
- Guides: a left-edge line starts at x; a right-edge line ends at x; coincident start and end is one line.
- Text never narrower than 13 units (120 px). Counts, kinds and layer data of boxes are unchanged by editing except position and size.

## Review Focus

- A drag with NaN, Infinity or enormous deltas: no NaN in the result, the box stays inside the page (Task 1).
- Dragging a text box onto another text box or a header: it stops at the edge, never overlaps, and a later drag away works (Task 1).
- Free toggled on then off: an off-lattice box is marked `off` while free; re-snapping it clears the mark (Task 1).
- Mirror or Flip on while editing: editing is disabled (pointer math would invert); the stored layout is untouched (Task 3).
- A kept edited layout round-trips through `serializeLayout`/`parseLayout` unchanged, `off` flags included (Task 2).

---

## File Structure

- `src/lib/layout/edit.ts`: `moveBox`, `resizeBox`, `isOff` (pure).
- `studio/lib/layoutsModel.ts`: `State.edits`, `State.free`; actions `setEdit`, `resetEdit`, `toggleFree`.
- `studio/tools/LayoutsTool.tsx`: pointer handling over the working pane, Free and Reset buttons.
- `scripts/test-layout-core.mjs` (edit and model tests), `scripts/test-layouts-tool.mjs` (drag in a browser), `.github/workflows/test-layout.yml` (paths already cover these files).

---

### Task 1: The edit rules

**Files:**
- Create: `src/lib/layout/edit.ts`
- Test: `scripts/test-layout-core.mjs` (add `edit.ts` to the bundle's exports)

**Interfaces:**
- Consumes: `Layout`, `Box`, `Lattice` (plan 1), `LATTICES`.
- Produces:
  - `type Edge = 'left' | 'right' | 'top' | 'bottom'`
  - `moveBox(layout: Layout, lattice: Lattice, index: number, dxUnits: number, dyUnits: number, opts: {free: boolean}): Layout`
  - `resizeBox(layout: Layout, lattice: Lattice, index: number, edge: Edge, dUnits: number, opts: {free: boolean}): Layout`
  - `isOff(layout: Layout, lattice: Lattice, index: number): boolean`
  - Both functions take the deltas from the layout **as it was when the drag began**, are pure, and return a new `Layout` with `boxes[index]` changed, `off` set or cleared by `isOff`, and `heightUnits` recomputed (at least `headerUnits + 58`, else the lowest box bottom including caption rows).

- [ ] **Step 1: Write the failing tests** (a fake measure as in the core tests; a Mobile layout dealt at loose 0, and a Six layout):
  - Move snaps: moving an image box by a raw dx of 2.4 units ends with `x` in the lattice `starts` or `x + w` in the lattice `ends`, and `y` on a row line on Mobile (whole unit on Six and Rail). Size is unchanged.
  - Resize snaps only the dragged edge: resizing `right` by +3.2 keeps `x` and changes `w` so `x + w` is in `ends`; `left` keeps `x + w`; `top` keeps the bottom; `bottom` keeps `y`.
  - Text minimum: shrinking a text box's right edge far left stops at `w >= 13`; a text box is never made narrower than 13 on any edge.
  - Text stops at the edge: build a layout with two text boxes side by side with a gap; dragging one onto the other by a large dx leaves no overlap and the box has moved toward the other as far as snapping allows; a header can't be dragged below the strip and a body box can't be dragged into it.
  - Pictures overlap: dragging an image onto another image is allowed and the moved box has `off: true`; dragging it back clears `off`; dragging an image onto a text box is blocked.
  - Free: with `free: true` a move by raw 2.4 lands on whole units (`x` = 2.4 rounded, an integer) and a box off the lattice lines has `off: true`; the same box moved with `free: false` snaps and `off` is cleared (when otherwise on the lattice).
  - Off rule (`isOff`): true when an edge is off the lattice lines, or a Mobile image is not square, or a picture overlaps another picture's footprint (caption rows included); false for a freshly dealt loose-0 layout's every box.
  - Purity and bounds: the input layout is deep-equal after the call; with deltas `NaN`, `Infinity`, `-1e9`, `1e9` the result has no NaN, every box is inside `0..58` horizontally, `y >= 0`, and the result equals the input for `NaN`.
  - `heightUnits` grows when a box is dragged below the page bottom and never goes below `headerUnits + 58`.
- [ ] **Step 2: Run** `node scripts/test-layout-core.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `edit.ts`.** Algorithm the tests do not determine:
  1. Non-finite delta: return the layout unchanged.
  2. Candidate positions. Move, snapped: `x` is the nearest among `{start}` and `{end - w}` over all lattice starts and ends (ties to the start); `y` is the nearest row line (Mobile: row starts of the box's own layer, global rows `Y0 + floor(g/n)*(squareUnits+gap) + (g%n)*(colUnits+gap)`; other lattices: whole units). Resize snaps only the dragged edge the same way (left to a start, right to an end, top to a row start or unit, bottom to a row end `rowStart + colUnits` or unit). Free: round to whole units, no lines.
  3. Validity: inside `0..58`, `y >= 0`, body boxes `y >= headerUnits`, a head's bottom `<= headerUnits`, `w >= 1`, `h >= 1`, text `w >= 13`, and no overlap (footprints, caption rows included) between any pair where at least one box is `text`, `head` or `sketches`.
  4. Stop at the edge: try the full raw delta, then `t = 1 - k/24` for `k = 1..24` times the raw delta (snapping each time); take the first valid candidate; if none, the original box.
  5. `layer` and `cols`: after the edit, `layer` is the first layer whose edges include both `x` and `x + w` (else the old `layer`), and `cols` the number of that layer's columns spanned (else the old `cols`).
- [ ] **Step 4: Run** the test. Expected: all `ok`.
- [ ] **Step 5: Commit** `git add src/lib/layout/edit.ts scripts/test-layout-core.mjs && git commit -m "layout: hand-edit rules (move, resize, snap, stop at the edge)"`.

### Task 2: Edits in the tool's state

**Files:**
- Modify: `studio/lib/layoutsModel.ts`
- Test: `scripts/test-layout-core.mjs`

**Interfaces:**
- Consumes: `Layout`.
- Produces: `State.edits: Record<number, Layout>` (keyed by wall index, cleared with the wall); `State.free: boolean` (default false); a helper `currentLayout(s: State): Layout | undefined` (the edit for the selected index, else the wall's); actions `{type: 'setEdit'; index: number; layout: Layout}`, `{type: 'resetEdit'; index: number}`, `{type: 'toggleFree'}`. `keep` saves `currentLayout(s)`. `deal` and `setLattice` clear `edits`. `toggle` of a view key does not touch `edits`.

- [ ] **Step 1: Write the failing tests:** `setEdit` then `currentLayout` returns the edited layout and the wall entry is unchanged; `resetEdit` restores the wall's; `deal` and `setLattice` clear edits; `keep` after an edit appends the **edited** layout (a copy); `toggleFree` flips `free` and touches nothing else; a kept edited layout survives `parseLayout(serializeLayout(x))` deep-equal, `off` flags included (Review Focus).
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** the state, helper and actions.
- [ ] **Step 4: Run** the test. Expected: all `ok`.
- [ ] **Step 5: Commit** `git commit -m "layout: edits in the tool state"`.

### Task 3: Dragging in the working pane

**Files:**
- Modify: `studio/tools/LayoutsTool.tsx`
- Test: `scripts/test-layouts-tool.mjs`

**Interfaces:**
- Consumes: `moveBox`, `resizeBox`, `currentLayout`, `setEdit`, `resetEdit`, `toggleFree`.
- Produces: the working pane shows `currentLayout`; clicking a box selects it (a 1px ink outline, inverted label, no transparency); the selected box has four edge handles (6 px hit areas, no fill) and its body is the move handle; pointer down starts a drag, each pointer move calls `moveBox` or `resizeBox` on the layout **as it was at pointer down** with the pixel delta divided by `unitPx`, and dispatches `setEdit`; pointer up ends it. A **Free** button (toggle, inverted when on) and a **Reset** button (disabled when the layout has no edit) join the pane's toolbar. Superseded: editing works with Mirror or Flip on; the overlay is flipped with the view and the pointer delta is negated per axis. The wall's thumbnails show edited layouts. Keep saves the edited layout.

- [ ] **Step 1: Write the failing browser test** in `scripts/test-layouts-tool.mjs` (stubbed client as now): deal, click a picture box, drag its body by about 25 px right and down with the mouse: its `left` is a lattice start (or `left + width` an end) in px and `top` a row line; the drag changed it by no more than a unit past the pointer. Drag its right edge: the `width` changes and the right edge is on an end. With Free on, the same drag lands on whole units, and an off-lattice box shows the OFF mark. Drag a text box onto another text box: no overlap afterwards. Press Reset: back to the dealt position. With Mirror on, a click does not select. Keep after an edit: the created `spec` parses back to the edited boxes. No console errors.
- [ ] **Step 2: Run** `node scripts/test-layouts-tool.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the pointer handling (pointer capture on the handle; positions read from the pane's bounding rect so scrolling cannot offset a drag) and the two buttons.
- [ ] **Step 4: Run** the test and `cd studio && npx tsc --noEmit` (compare with the 25 existing errors: none new). Expected: all `ok`.
- [ ] **Step 5: Commit** `git commit -m "layout: drag, resize and snap in the working pane"`.

### Task 4: Run everything

- [ ] **Step 1: Run** `node scripts/test-layout-core.mjs`, `node scripts/test-layout-schema.mjs`, `node scripts/test-layout-browser.mjs`, `node scripts/test-layouts-tool.mjs`. Expected: all pass.
- [ ] **Step 2: Acceptance (Chris).** In the trial Studio: deal on Mobile, pick a layout, move and resize boxes, toggle Free, Reset, Keep. He judges the feel of the snapping and the stopping.

---

## Self-Review

- **Spec coverage.** Per-edge snapping (Task 1), shared guide lines as snap targets (Task 1), text minimum (Task 1), OFF marking (Task 1), one Free toggle (Tasks 2, 3), Keep saves edits (Tasks 2, 3). Deliberately later: lock levels per box, add/remove boxes, Own styles editor, underlay, frames, flow regions, lattice editor, reopening a kept layout.
- **Type consistency.** `Layout`, `Box`, `Lattice` as in plan 1; `Edge` defined here once.
- **Open risk.** Snapping each box edge to the union of all layers' lines can leave a Mobile box with edges from different layers; `layer` and `cols` fall back to the old values then. Chris judges this in acceptance.
