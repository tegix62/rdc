# One layout engine, phase 2b: sets in blog posts

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A sketches box in a blog post's layout takes the next run of the post's pictures and shows them as a grid, cluster or gather at their real shapes, on the site and in the Studio Layout view, with every existing post and layout drawn exactly as before.

**Architecture:** `postFlow.ts` learns one new kind of piece (a run of pictures bound for a sketches box). `placedBoxes`/`postCells` include sketches boxes; a pure `setSpots` turns a set mode and the pictures' real ratios into percentage positions using the shared `fillSet`; `LayoutPost.astro` draws them. The Layouts tool gets an "Add Sketches" button so a layout can have such a box. `postInventory` and `dealForPost` are **not** changed: dealt candidates still have no sketches box, so nothing existing moves.

**Tech Stack:** TypeScript (esbuild-bundled for tests), Astro, plain CSS in `src/styles/parts/03-blog.css`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-one-layout-engine-design.md` ("Posts get both", sets half). Builds on plan 2a (`docs/superpowers/plans/2026-12-10-one-layout-engine-2a.md`): `fillSet`, `SetMode`, `Box.set`.

## Scope note

Screen pages in a post (the other half of "Both") is a proposal in the design doc and needs Chris's yes before its plan (2c).

## Global Constraints

- A post with no sketches box in its layout must come out of `postCells` exactly as today: `JSON.stringify(postCells(layout, body))` equal before and after for every existing fixture (Task 1 stores the hashes from the unchanged code first).
- `scripts/test-post-baseline.mjs`, `scripts/test-post-deal.mjs`, `scripts/test-post-layout-view.mjs`, `scripts/test-layout-core.mjs` and `node scripts/test-goldens.mjs` (152 deck, 120 layouts) pass unchanged after every task.
- A sketches box with fewer than 2 pictures to take is left empty and not drawn (as an empty picture box is today); it never draws a placeholder on the public site.
- Saved layouts stay asset-free; nothing about a picture is stored in a layout.
- Pictures keep the site's rules: a photo is cropped from its hotspot only inside a picture box; inside a set every picture is shown whole at its own shape (never cropped).
- On a phone (the existing one-column fallback of the layout grid) a set is a plain two-column grid in reading order.
- Studio UI as in 2a (hard edges, 1px boxes). Commit trailers as in 2a. Develop on `claude/brave-cori-ij0id0`; no PR; no deploy.

## Review Focus

1. A post whose layout has a sketches box but whose body has no pictures (or one): the box is empty, nothing breaks, text and other boxes lay out as without it. Task 1.
2. A picture with no file or no dimensions inside a run: it is skipped from the set, not drawn broken, and the others still fit. Task 2.
3. More pictures than the box's `tiles`: the box takes `tiles` of them and the rest go on to the next sketches box or the picture boxes, then below as today. Task 1.
4. A pinned picture (`layout.pins`) is never swallowed by a set. Task 1.
5. Mirror and flip views (`layout.mirror`, `layout.flip`) place the sketches box where the other boxes go. Task 1.

---

### Task 1: Sketches boxes take runs of pictures

**Files:**
- Modify: `src/lib/layout/postFlow.ts` (`Piece` kind, `placedBoxes`, `sortedPieces`/`postCells`, `Cell`)
- Test: `scripts/test-post-sets.mjs` (new; add to `.github/workflows/build-check.yml` next to `test-layout-sets.mjs`)

**Interfaces:**
- Produces:
  - `Piece.kind` becomes `'prose' | 'blocks' | 'set'`; a set piece's `items` are 2 or more consecutive `image` body items (a run in body order, no other item between, no `boxBreak` between).
  - `Cell` gains `set?: {mode: SetMode; w: number; h: number}` (the box's mode, width and height in units) on cells whose piece is a set.
  - `placedBoxes(layout)` includes boxes of kind `'sketches'`.
- Consumes: `Box.set`, `Box.tiles`, `SetMode` (2a).
- Rule (the algorithm the signature does not determine): sketches boxes, in reading order, each take the next maximal run of consecutive unpinned `image` pieces of length ≥ 2, at most `box.tiles` of them (or the whole run if `tiles` is absent); a run longer than the box holds is split, the part taken forms the set piece and the remainder stays as ordinary media pieces; a run of 1 is never a set. Only after sets are assigned do the remaining media pieces fill the picture boxes as today. With no sketches box the function is the code it is today.

- [ ] **Step 1: Store the baseline.** Run the existing post tests (`node scripts/test-post-deal.mjs`, `node scripts/test-post-baseline.mjs`, `node scripts/test-post-layout-view.mjs`); all `all passed`. In `test-post-sets.mjs` build three fixture layouts (one with text and image boxes only, one mirrored, one flipped) and a body of mixed blocks and images, and record `sha256(JSON.stringify(postCells(layout, body)))` for each from the **unchanged** code; paste the three hashes into the test as constants. Expected: the test passes against unchanged code.
- [ ] **Step 2: Write the failing tests** in `test-post-sets.mjs`: (a) layout with one sketches box (`tiles: 4`, `set: 'gather'`, hand-built, `x:0,y:10,w:38,h:18`) and a body of 5 consecutive images: the cell for that box has `piece.kind === 'set'`, 4 items, `cell.set` equals `{mode: 'gather', w: 38, h: 18}`, and the fifth image is in `rest`; (b) same layout, body with one image: no cell for the sketches box, the image is in `rest`; (c) same layout plus one picture box, body of 2 images: the set takes both, the picture box is empty; (d) a body of image, text, image: no run of 2, no set; (e) a pin on the first of 3 consecutive images to a picture box: the set takes only the other two; (f) mirror and flip place the set cell where the other boxes are placed (`grid-column` starts at `units - x - w + 1`).
- [ ] **Step 3: Run it, watch (a)–(f) fail** (`node scripts/test-post-sets.mjs`); the three baseline hashes still pass.
- [ ] **Step 4: Implement** as the rule above; extend `sortedPieces` to keep `order` for set pieces so leftovers sort back into writing order.
- [ ] **Step 5: Verify.** `node scripts/test-post-sets.mjs`, the three existing post tests, `node scripts/test-layout-core.mjs`, `node scripts/test-goldens.mjs`. Expected: all pass, hashes unchanged.
- [ ] **Step 6: Commit** `feat(layout): a sketches box in a post layout takes a run of pictures`.

---

### Task 2: The set's positions from the pictures' real shapes

**Files:**
- Create: `src/lib/layout/postSet.ts`
- Test: `scripts/test-post-sets.mjs` (extend)

**Interfaces:**
- Consumes: `fillSet`, `SetMode` (2a); `Cell.set` (Task 1).
- Produces: `export function setSpots(mode: SetMode, ratios: number[], w: number, h: number): {pct: {i: number; x: number; y: number; w: number; h: number}[]} | null` — `ratios` are width/height of each picture (pictures without usable dimensions are removed by the caller before this, and their index kept by the caller); positions are percentages (0–100) of the box; `null` when the mode cannot place every picture, in which case the caller draws the grid. Uses `fillSet(mode, tiles, w, h, 1, false)`; `'grid'` returns `null` (the caller's grid). For `gatherL`/`gatherR` that cannot hold every picture it tries plain `gather` first (the rule the Layouts tool uses).
- Also produces `export function gridCols(n: number): number` — columns for the plain grid and the phone fallback: 2 up to 6 pictures, 3 beyond.

- [ ] **Step 1: Write the failing tests:** for each of `cluster`, `gather`, `gatherL`, `gatherR` with 6 pictures of mixed ratios (`[1.5, 1, 0.75, 1.33, 1, 1.5]`) in a 38×28 box: `setSpots` returns 6 spots, every spot inside 0–100% on both axes (±1e-6), no two spots overlap; `setSpots('grid', …)` is `null`; a box too small to hold the pictures returns `null`; `gridCols(2) === 2`, `gridCols(6) === 2`, `gridCols(7) === 3`; with ratio `NaN` or `0` in the input the function does not throw (the caller strips those, but a bad value must not hang).
- [ ] **Step 2: Run, watch it fail** (module missing).
- [ ] **Step 3: Implement** `postSet.ts` as above.
- [ ] **Step 4: Verify** `node scripts/test-post-sets.mjs`, `node scripts/test-goldens.mjs`. Expected: pass.
- [ ] **Step 5: Commit** `feat(layout): where a post's set puts each picture`.

---

### Task 3: The site draws the set

**Files:**
- Modify: `src/components/LayoutPost.astro` (a cell whose piece is a set), `src/styles/parts/03-blog.css` (set cell styles, phone fallback)
- Test: `scripts/test-post-sets.mjs` (extend, using the built HTML), `scripts/test-post-baseline.mjs` (must still pass)

**Interfaces:**
- Consumes: `Cell.set`, set pieces (Task 1); `setSpots`, `gridCols` (Task 2); `imageUrl`, `imageDimensions` from `src/lib/image` (as `LayoutPost.astro` already uses).
- Produces markup: `<div class="layout-post__cell layout-post__cell--set" data-set="gather">` containing `<figure class="layout-post__tile" style="left:X%;top:Y%;width:W%;height:H%"><img …></figure>` per picture (absolute positions in a `position:relative` box whose height is the grid cell's); when `setSpots` returns `null` the same figures carry no inline position and the cell has class `layout-post__cell--grid` (CSS grid, `gridCols(n)` columns, each tile at its own aspect ratio via `aspect-ratio` from the picture's dimensions). Images are `object-fit: contain`, never cropped. A picture with no `imageUrl` is skipped.

- [ ] **Step 1: Write the failing test:** build the site (`npm run build`) is too heavy per test; instead render `LayoutPost` through the project's existing post fixture path used by `scripts/test-post-baseline.mjs` (read it first and reuse its page-loading helper) with a layout carrying a sketches box (`set: 'cluster'`, 4 tiles) and a body of 4 images with dimensions; assert in Chromium: the cell has `data-set="cluster"`, 4 `figure` elements, each fully inside the cell's box, none overlapping, none cropped (`img` computed `object-fit` is `contain`); at a 390px-wide viewport the cell is the two-column grid (tiles share a row in pairs, and no tile is absolutely positioned). If the baseline test has no reusable helper, write the page through `postCells`/`LayoutPost` in the demo-build pattern `scripts/build-rooms-demo.mjs` uses and say so in the ledger as a ruling.
- [ ] **Step 2: Run, watch it fail** (no `data-set` markup).
- [ ] **Step 3: Implement** the markup and CSS above. The existing picture-cell rules (`layout-post__cell--picture`) must not match set cells.
- [ ] **Step 4: Verify.** The new test, `node scripts/test-post-baseline.mjs` (the baseline proofs for text rows must be untouched), `node scripts/test-post-deal.mjs`, `npm run build`, and look at screenshots of the cluster, gather and grid cases at 1280px and 390px. Expected: tests pass; tiles inside the box, none cut off, text beside the set on its baseline.
- [ ] **Step 5: Commit** `feat(site): a post's sketches box draws as a cluster, gather or grid`.

---

### Task 4: A way to put a sketches box in a layout

**Files:**
- Modify: `studio/lib/layoutsModel.ts` (`addPiece` accepts `'sketches'`), `studio/tools/LayoutsTool.tsx` (the Add row gets a "Sketches" button)
- Test: `scripts/test-layout-core.mjs` (extend the `addPiece` cases) and `scripts/test-layouts-tool.mjs`

**Interfaces:**
- Consumes: `deal`'s sketches handling (it already places one sketches box for `inventory.sketches > 0`).
- Produces: `addPiece(l, kind: Kind, measure, amount, seed)` — for `'sketches'` it sets `inventory.sketches` to 6 if the layout has no sketches box (a second sketches box is refused by returning `undefined`, as the dealer allows one), then deals around the held boxes exactly as for the other kinds.

- [ ] **Step 1: Write the failing tests:** `addPiece(layout, 'sketches', …)` on a layout with none returns a layout with exactly one sketches box of 6 tiles and all earlier boxes unchanged; on a layout that already has one returns `undefined`; in the tool the Add row shows "Sketches", and after clicking it a sketches box is in the working pane and the Sets row (2a) is enabled once it is selected.
- [ ] **Step 2: Run, watch them fail.**
- [ ] **Step 3: Implement** both edits.
- [ ] **Step 4: Verify** `node scripts/test-layout-core.mjs`, `node scripts/test-layouts-tool.mjs`, `bash .superpowers/sdd/2026-12-09-rooms-one-update-screen/browser.sh` (the Composer is touched by nothing here but runs), `node scripts/test-goldens.mjs`, Studio build. Expected: pass.
- [ ] **Step 5: Commit** `feat(studio): add a sketches box to a layout`.

---

### Task 5: The Studio Layout view shows the set

**Files:**
- Modify: whichever component draws a post's body into boxes in the Studio Layout view (find it with `grep -rn "postCells" studio/`); it must treat set cells like picture cells for drag, drop and selection.
- Test: `scripts/test-post-layout-view.mjs` (extend)

**Interfaces:**
- Consumes: set pieces and `Cell.set` (Task 1), `setSpots` (Task 2).
- Produces: in the Layout view a set cell draws its pictures at the `setSpots` positions (or the grid), is selectable as one box, and a picture dropped on it is pinned to the box by the existing pin mechanism only if the box is a picture box; dropping onto a set box is refused with the view's usual message ("That box holds a set").

- [ ] **Step 1: Read the view and its test** (`scripts/test-post-layout-view.mjs`) and write the failing test: with a sketches-box layout and a 4-image body the view shows 4 tiles inside the box; dropping an item on the set box is refused and the layout is unchanged.
- [ ] **Step 2: Run, watch it fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify** `node scripts/test-post-layout-view.mjs`, `node scripts/test-post-sets.mjs`, Studio build, then screenshots of the Layout view with a set. Expected: pass; set visible and not draggable by drop.
- [ ] **Step 5: Commit** `feat(studio): the Layout view shows a post's set`.

---

## What 2b leaves

Screen pages in a post (plan 2c, after Chris answers the proposal), sets in the dealt post candidates (`postInventory` counting runs of pictures), the rooms moving onto the shared page model and steering (the old step 5), and the page-builder Layout block for non-post pages.
