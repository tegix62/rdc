# Post Layout View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Layout view on every blog post in Studio that shows the post's real text and pictures placed exactly as the page places them, lets Chris move and resize the post's boxes, and lets him drag content between boxes (pins), all saved to the post's draft.

**Architecture:** One placement function (`postCells` in `src/lib/layout/postFlow.ts`) is used by the page and the view, so they cannot disagree. The view is a Studio document view (`S.view.component`) that reads the live draft, draws the same CSS grid the page draws (scaled), and writes `layoutSpec` on the draft only. Box editing reuses `src/lib/layout/edit.ts`; content moves are `pins: {itemKey: boxId}` stored in the layout and honoured by `postCells`.

**Tech Stack:** TypeScript, React 19 (Studio, Sanity 6), plain CSS grid, esbuild + Playwright test scripts in `scripts/`.

**Spec:** `docs/superpowers/specs/2026-12-07-post-layout-view-design.md`. Related: `docs/superpowers/specs/2026-12-06-layout-tool-design.md` (sections "Placement by kind", "Adapts to words", "Desktop scale").

## Global Constraints

- The layout field holds boxes, ids and pins only: no image references, no text, no asset-looking strings (`assertNoAssetRefs` in `src/lib/layout/spec.ts` must keep passing; kept layouts are public placeholder documents).
- Every write goes to the post's **draft**, never the published document and never the kept `layout` document. Use `useDocumentOperation(publishedId, 'blogPost').patch`.
- Look: hard square edges, 1px rules, no transparency (solid ink `#1a1a1a`, flat grey `#b8b8b8`, paper), selection is an opaque 1px edge. No subtext on controls, compact, no settings panels. Match `studio/tools/ui.tsx` (`btn`, `INK`, `PAPER`, `label`, `row`).
- The Layout view is a second tab on a blog post; the Form stays the default view.
- No AI hand in the design; stand-ins are plainly placeholder.
- Never push to main. Branch `claude/kind-sagan-v7eu9n`. Commit trailers as given in your session's attribution reminder. No model identifiers in repo text.
- Any new browser workflow step keeps the repo rule: after checkout, the `NODE_OPTIONS=--import=.../scripts/lib/test-images-off.mjs` step (checked by `scripts/test-workflows-no-pictures.mjs`).
- Desktop scale is fixed: `LAYOUT_PX` 1104 and `LAYOUT_TEXT_PX` 18 (`postFlow.ts`); the view scales both by `paneWidth / 1104`.

## Review Focus

- **View and page disagree.** For the same layout and body, the view's cells (box, piece, grid-row span) equal `postCells` output, at any pane width. Test in Task 1 and again after pins in Task 6.
- **A drop that breaks writing order.** A pin that would put a later paragraph in an earlier box than an earlier pin is refused and nothing is saved (Task 6).
- **Stale pins** (item deleted from the post, box deleted from the layout) are ignored by `postCells`, never throw, and never leave a box empty that would otherwise have filled (Task 6).
- **Mirror/flip on a layout from the Layouts tool.** Editing in the view must edit the boxes as seen; the flags are baked into the boxes first (Task 2).
- **Typing speed.** The view must not re-run placement more than once per animation frame while the draft changes (Task 1); drags write only on drop.
- **Published copy untouched.** Editing a published post with the view open creates/updates a draft only (Task 3 test checks the patch target).

## File Structure

- Create `studio/components/PostLayoutView.tsx`: the view (pane scaling, grid, selection, drags, drop targets). One responsibility: draw the post on its layout and report edits as a new `Layout`.
- Create `studio/lib/postLayoutOps.ts`: pure helpers the view uses: `bakeView`, `addBoxAt`, `deleteBox`, `pinItem`, `unpinItem`, `dragUnit`, `needsConfirm`. No React.
- Create `studio/lib/measureDom.ts`: `measureFromDom` moved out of `studio/tools/LayoutsTool.tsx` so the view can add boxes with the same measure.
- Modify `src/lib/layout/types.ts` (`Box.id?`, `Layout.pins?`), `src/lib/layout/spec.ts` (validate both), `src/lib/layout/postFlow.ts` (`postCells` honours pins; export `pinTakes`).
- Modify `studio/structure.ts` (`defaultDocumentNode`), `studio/tools/LayoutsTool.tsx` (import moved measure; confirm before replacing).
- Tests: `scripts/test-layout-core.mjs` (pure), new `scripts/test-post-layout-view.mjs` (browser, stubbed `sanity`, modelled on `scripts/test-layouts-tool.mjs`), `scripts/test-layouts-tool.mjs` (confirm). Add the new script and `studio/components/PostLayoutView.tsx`, `studio/lib/postLayoutOps.ts` to `.github/workflows/test-layout.yml` (paths and a run step).

---

## STAGE 1: the live, read-only Layout view

### Task 1: The view, the tab, and its test

**Files:**
- Create: `studio/components/PostLayoutView.tsx`, `scripts/test-post-layout-view.mjs`
- Modify: `studio/structure.ts`, `.github/workflows/test-layout.yml`

**Interfaces:**
- Consumes: `postCells(layout, body): {cells, rest, units, rows}`, `parsePostLayout(spec): Layout | null`, `pictureFit(item)`, `LAYOUT_PX`, `LAYOUT_TEXT_PX`, `visibleLength` from `src/lib/layout/postFlow.ts`; `UserViewComponent` type from `sanity/structure`.
- Produces: `export const PostLayoutView: UserViewComponent`; in `structure.ts`, `defaultDocumentNode` returns `S.document().views([S.view.form(), S.view.component(PostLayoutView).title('Layout')])` for `schemaType === 'blogPost'` and `S.document()` otherwise. Later tasks add props/behaviour inside this file only.

- [ ] **Step 1: Write the failing browser test** `scripts/test-post-layout-view.mjs`: copy the harness of `scripts/test-layouts-tool.mjs` (esbuild bundle with a `sanity` stub, Playwright page, `check()` helper). The stub must export `useClient` (with `.config()` returning `{projectId: 'p', dataset: 'd'}` and `fetch` returning `[]`) and `useDocumentOperation` (returns `{patch: {execute: (ops) => (window.__patches ||= []).push(ops), disabled: false}}`). Mount `PostLayoutView` with `props = {documentId: 'post1', document: {displayed: <fixture>}}`. Fixture: a `post` lattice layout (use `LATTICES.post` + `deal` as `scripts/test-layout-core.mjs` does, or a hand-written layout with two text boxes and two image boxes), body of 6 paragraphs, 2 images, one heading. Assertions:
  - with no `layoutSpec`: the text "Put a layout on this post" is shown and `[data-cell]` count is 0;
  - with a layout: `[data-cell]` count equals `postCells(layout, body).cells.length`, and each cell's inline `grid-row` span equals the one in `postCells` (compare the `style` strings);
  - text boxes show the real paragraph text (a known sentence appears once);
  - pictures that exceed the picture boxes are listed in `[data-rest]`, as `postCells(...).rest` says;
  - at pane widths 700 and 1100, the cell list is identical (placement does not depend on width), and the computed `font-size` of a text cell is `18 * width / 1104` px within 0.5;
  - re-rendering with an edited draft (a paragraph added) updates the cell text within 100 ms, and placement ran at most once per animation frame (count calls through an exposed counter `window.__placements`);
  - no patch is ever executed (`window.__patches` empty) in this stage.
- [ ] **Step 2: Run it to see it fail.** Run: `node scripts/test-post-layout-view.mjs`. Expected: FAIL (module `studio/components/PostLayoutView.tsx` not found).
- [ ] **Step 3: Implement `PostLayoutView` in `studio/components/PostLayoutView.tsx`.**
  - Read `props.document.displayed` (`body`, `layoutSpec`); `parsePostLayout`; none → one line "Put a layout on this post from Layouts (Use on post)." in the tool's `label` style.
  - Measure the pane with `ResizeObserver` into `w`; set CSS var `--s = w / LAYOUT_PX`. The grid is `container-type: inline-size; display: grid; grid-template-columns: repeat(units, 1fr); grid-auto-rows: minmax(calc(100cqw / units), auto)`, the same as `.layout-post__grid` in `src/styles/parts/03-blog.css`, with `fontSize: calc(18px * var(--s))` and the text leading/paragraph spacing from the page's CSS (1.75 line, 1.45 line paragraph gap, headings 1.2 line, first cell's first paragraph at 1.5 line) so row heights follow the same estimate.
  - Each cell is `<div data-cell style={cell.style}>`; text cells render each block as `<p>`/heading in plain text (marks ignored); picture cells show the image filling the cell (`object-fit: cover`, or `contain` inside a 1px box when `pictureFit(item) === 'whole'`); any other block type shows a labelled box (type name, 1px border).
  - Image URL is built by hand from `asset._ref` (`image-<id>-<W>x<H>-<ext>` becomes `https://cdn.sanity.io/images/<projectId>/<dataset>/<id>-<W>x<H>.<ext>?w=800&auto=format`), no new dependency. Fetch `hasAlpha` once per set of refs with `client.fetch('*[_id in $refs]{_id, "hasAlpha": metadata.hasAlpha}', {refs})` and merge it into the items before `postCells`, so the view and the page agree on Crop/Whole.
  - `rest` pieces render below the grid in `[data-rest]`, as the page renders `after`.
  - Throttle: compute `postCells` in a `requestAnimationFrame`-batched state update keyed on `body`/`layoutSpec`; bump `window.__placements` only under `process.env.NODE_ENV !== 'production'`.
  - `studio/structure.ts`: `defaultDocumentNode = (S, {schemaType}) => ...` per the Interfaces block; update the comment above it (the Form is still the default).
- [ ] **Step 4: Run it to see it pass.** Run: `node scripts/test-post-layout-view.mjs`. Expected: all `ok`, exit 0. Also run `node scripts/test-schema-shape.mjs` (it reads `structure.ts` conventions) and `cd studio && npx tsc --noEmit` (no new errors beyond the 26 that already exist; compare the count).
- [ ] **Step 5: CI.** In `.github/workflows/test-layout.yml` add the new paths (`studio/components/PostLayoutView.tsx`, `studio/lib/postLayoutOps.ts`, `scripts/test-post-layout-view.mjs`, `src/lib/layout/**` is already there) and a run step `node scripts/test-post-layout-view.mjs` after the layouts-tool step. Run `node scripts/test-workflows-no-pictures.mjs`.
- [ ] **Step 6: Commit** (`Layout view on blog posts: live, read-only`) and push.

**STAGE 1 GATE:** Chris looks at the Layout tab on his test post in the Studio build and compares it to the preview site. Record his verdict in the design doc's Stages section before Stage 2.

---

## STAGE 2: editing boxes from the view

### Task 2: Move `measureFromDom`; bake mirror and flip

**Files:**
- Create: `studio/lib/measureDom.ts`, `studio/lib/postLayoutOps.ts`
- Modify: `studio/tools/LayoutsTool.tsx` (lines near 60-90: import instead of define), `scripts/test-layout-core.mjs`

**Interfaces:**
- Produces: `export function measureFromDom(unitPx: number, types: TypeStyles): Measure` (moved unchanged, same disposal convention `dispose?()`); `export function bakeView(layout: Layout): Layout` in `postLayoutOps.ts`: returns a layout whose boxes are as seen (`placedBoxes` mirror/flip applied to every box, `mirror`/`flip` removed). Pure, never mutates its argument.

- [ ] **Step 1: Failing test** in `scripts/test-layout-core.mjs` (load `postLayoutOps.ts` through the same esbuild bundle the file already builds): for a layout with `mirror: true`, `bakeView(l)` has no `mirror`, its box x values equal `units - x - w` of the originals, and `placedBoxes(bakeView(l)).boxes` equals `placedBoxes(l).boxes`; same for `flip` with y/`heightUnits`; for a layout with neither flag it returns an equal layout; the argument is unchanged (deep-equal to a JSON copy taken before).
- [ ] **Step 2:** Run `node scripts/test-layout-core.mjs`. Expected: FAIL (bakeView undefined).
- [ ] **Step 3:** Move `measureFromDom` into `studio/lib/measureDom.ts` and import it in `LayoutsTool.tsx`; implement `bakeView`.
- [ ] **Step 4:** Run `node scripts/test-layout-core.mjs` and `node scripts/test-layouts-tool.mjs` (the tool still behaves as before). Expected: all pass.
- [ ] **Step 5: Commit** (`Layout view: share the text measure, bake mirror/flip`).

### Task 3: Move and resize boxes in the view, saved to the draft

**Files:**
- Modify: `studio/components/PostLayoutView.tsx`, `studio/lib/postLayoutOps.ts`, `scripts/test-post-layout-view.mjs`

**Interfaces:**
- Consumes: `moveBox`, `resizeBox`, `resizeCorner`, `Edge`, `Corner` from `src/lib/layout/edit.ts`; `layoutLattice` from `studio/lib/layoutsModel.ts`; `serializeLayout` from `src/lib/layout/spec.ts`; `bakeView`.
- Produces: in the view, a selected box (opaque 1px edge); pointer drag on a box's middle moves it, on an edge or corner resizes it, with the Layouts tool's snapping and a **Free** toggle (same `btn` look). A write function inside the view: `save(next: Layout)` that calls `patch.execute([{set: {layoutSpec: serializeLayout(next)}}])`.

- [ ] **Step 1: Failing tests** (add to `scripts/test-post-layout-view.mjs`): click a text box then drag its right edge by one column's pixel width: exactly one patch is executed, on drop, not during the drag; the patch is a single `set` of `layoutSpec` whose parsed boxes differ from the original in that box's width only; the patch target is the draft path through `useDocumentOperation(documentId)` with the published id (stub records the id it was created with and the test checks it is `post1`, not `drafts.post1`); a layout stored with `mirror: true` is saved with the flag removed and boxes baked; Free on lets a drop land off the lattice lines; a move that would overlap text with text stops at the edge (same result as calling `moveBox` directly, so compute the expectation with `moveBox`); no patch executes for a click without movement (under 3px).
- [ ] **Step 2:** Run `node scripts/test-post-layout-view.mjs`. Expected: new checks FAIL.
- [ ] **Step 3: Implement.** Port `begin`/`dragTo`/`endDrag` from `LayoutsTool.tsx` (lines ~302-330) to the view. While a drag is in progress render the layout **as drawn**: a wireframe of every box at its drawn geometry (no content, a kind label), because drag deltas are in drawn units and the page's fitted heights are not 1:1 with them; on drop write once, then return to the fitted view. Pixel to unit scale is `w / units`. Apply `bakeView` before the first edit. Selection clears on Escape.
- [ ] **Step 4:** Run `node scripts/test-post-layout-view.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** (`Layout view: move and resize boxes`).

### Task 4: Add and delete boxes

**Files:**
- Modify: `studio/components/PostLayoutView.tsx`, `studio/lib/postLayoutOps.ts`, `scripts/test-post-layout-view.mjs`, `scripts/test-layout-core.mjs`

**Interfaces:**
- Consumes: `addPiece(l, kind, measure, amount, seed)` and `removeBox(l, i)` from `studio/lib/layoutsModel.ts`, `measureFromDom`.
- Produces: `export function addBoxAt(layout: Layout, kind: 'text' | 'image', measure: Measure, seed: number): Layout | undefined` and `export function deleteBox(layout: Layout, index: number): Layout` in `postLayoutOps.ts` (thin, bakes view first; `undefined` when no room). Buttons **+ Text**, **+ Picture**, **Delete** (also the Delete key) in the view.

- [ ] **Step 1: Failing tests.** Pure (`test-layout-core.mjs`): `deleteBox` removes exactly that box and lowers that kind's `inventory` count; `addBoxAt` with a measure stub adds one box of the kind and raises the count; both leave the argument unchanged. View: **+ Picture** executes one patch whose parsed layout has one more `image` box; **Delete** with a selected box executes one patch with one fewer box; with nothing selected **Delete** is disabled and executes nothing.
- [ ] **Step 2:** Run both scripts. Expected: new checks FAIL.
- [ ] **Step 3: Implement** the helpers and the three controls (compact row above the grid, `btn` style, no subtext).
- [ ] **Step 4:** Run `node scripts/test-layout-core.mjs` and `node scripts/test-post-layout-view.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** (`Layout view: add and delete boxes`) and push.

**STAGE 2 GATE:** Chris tries moving, resizing, adding and deleting boxes on the test post and checks the preview site after a rebuild. Record his verdict before Stage 3.

---

## STAGE 3: moving content (pins)

### Task 5: Pins in the layout format

**Files:**
- Modify: `src/lib/layout/types.ts`, `src/lib/layout/spec.ts`, `studio/lib/postLayoutOps.ts`, `scripts/test-layout-core.mjs`

**Interfaces:**
- Produces: `Box.id?: string` (pattern `^[a-z0-9]{1,12}$`); `Layout.pins?: Record<string, string>` (item `_key` to box id); in `postLayoutOps.ts`: `ensureIds(layout: Layout): Layout` (adds `id` `b1`, `b2`, … to boxes lacking one, unique, never changes an existing id); `pinItem(layout: Layout, key: string, boxId: string): Layout` (ensures ids on the layout first is the caller's job; this sets `pins[key] = boxId`, replacing any pin of that key); `unpinItem(layout, key): Layout`; `dragUnit(body: unknown[], key: string): string` returns the `_key` of the first block of the unit that contains `key` (a heading and the paragraph after it are one unit, represented by the heading's key; consecutive `listItem` blocks are one unit, represented by the first item's key; anything else is its own key; an unknown key returns itself).

- [ ] **Step 1: Failing tests** in `test-layout-core.mjs`: `parseLayout` accepts a layout with ids and pins and returns them; rejects a non-string pin value, a pin value that is not a string id, a box id that fails the pattern, `pins` that is an array; a pin whose key or value looks like an asset (`image-abc123-100x100-jpg`) throws the existing asset error; `serializeLayout` of a layout with pins round-trips; `ensureIds` gives distinct ids, keeps existing ones, leaves the input unchanged; `dragUnit` cases: paragraph alone, heading then paragraph (either key gives the heading's), a three-item list (any item gives the first), unknown key.
- [ ] **Step 2:** Run `node scripts/test-layout-core.mjs`. Expected: new checks FAIL.
- [ ] **Step 3: Implement** types, `parseLayout` validation (`pins` optional object of string to string, at most 200 entries; ids per the pattern; ids unique within a layout), and the helpers.
- [ ] **Step 4:** Run `node scripts/test-layout-core.mjs`, `node scripts/test-layout-schema.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** (`Layouts: box ids and pins in the saved format`).

### Task 6: `postCells` honours pins; `pinTakes`

**Files:**
- Modify: `src/lib/layout/postFlow.ts`, `scripts/test-layout-core.mjs`

**Interfaces:**
- Consumes: Task 5 types.
- Produces: `postCells` unchanged in signature and, with no `pins`, unchanged in output (the existing tests are the guard). New `export function pinTakes(layout: Layout, body: unknown, key: string): boolean`: true when, with `layout.pins` as given, the item with that `_key` is placed in the box `pins[key]` (for text: it starts that box).

Rules (the spec's "Moving content"):
- **Media** (anything not text): pinned items take their pinned boxes first (box must exist, be a non-text box, and not already taken by an earlier pin; otherwise the pin is ignored); the remaining media fill the remaining non-text boxes in reading order. Pictures that still do not fit go to `rest`.
- **Text:** a pinned block begins its pinned box. Use the pinned blocks in writing order as anchors; their boxes (in reading order) must be strictly increasing, otherwise the later pin is ignored. Blocks before the first anchor share the boxes before its box; blocks from one anchor to the next share the boxes from its box up to, not including, the next anchor's box; blocks after the last anchor share the boxes from its box on; each segment is cut with `shareText(pieces, areas)` as today (so the heading and list cut rules and `/next` forced breaks still hold). A segment with blocks but no boxes, or that `shareText` cannot cut, makes that anchor ignored (fall back to the pin-free result for the whole text).
- A pin whose key is not in the body, or whose box id is not in the layout, is ignored.

- [ ] **Step 1: Failing tests** in `test-layout-core.mjs`, using a layout of 2 text boxes (areas 1:1) and 3 picture boxes and a body of 6 paragraphs, 3 pictures (keys `p1..p6`, `i1..i3`): (a) pin `i3` to the first picture box: `i3` sits there and `i1`, `i2` fill the other two in order; (b) pin `i1` and `i2` to each other's box (a swap): both swapped; (c) pin `p4` to the second text box: the second box starts with `p4`, the first holds `p1..p3`; (d) pin `p4` to the first text box: `pinTakes` is false and the result equals the pin-free result; (e) pins `p5` to box 1 and `p2` to box 2 (out of writing order): the later-written one (`p5`) is ignored, `p2` takes, and `pinTakes(…, 'p5')` is false; (f) a pin to a box id that does not exist, and a pin of a key that is not in the body: output equals the pin-free output and nothing throws; (g) heading `h` before `p3` pinned to box 2: the heading and `p3` are first in box 2; pinning `p3` itself would leave the heading at the end of box 1, so `pinTakes` for `p3` is false (the view pins the unit via `dragUnit`, tested in Task 5); (h) a pinned item deleted from the body leaves the other placement as if unpinned; (i) a `boxBreak` between paragraphs still forces a box boundary alongside a pin; (j) no `pins` field: every existing test in the file still passes, unchanged.
- [ ] **Step 2:** Run `node scripts/test-layout-core.mjs`. Expected: new checks FAIL, old ones pass.
- [ ] **Step 3: Implement** in `postFlow.ts` (pins resolved to box index by id; segments as above; `pinTakes` runs `postCells` and inspects the cell that holds the key's piece).
- [ ] **Step 4:** Run `node scripts/test-layout-core.mjs` and `node scripts/test-layout-browser.mjs` (the page still renders). Expected: all pass.
- [ ] **Step 5: Commit** (`Posts on a layout: pinned content`).

### Task 7: Drag content in the view

**Files:**
- Modify: `studio/components/PostLayoutView.tsx`, `scripts/test-post-layout-view.mjs`

**Interfaces:**
- Consumes: `ensureIds`, `pinItem`, `unpinItem`, `dragUnit`, `pinTakes`, `bakeView`, `save` from Task 3.
- Produces: a two-button control **Boxes | Content** (same look as the tool's toggles; default Boxes). In Content, a pointer drag from a cell shows a 1px-edge ghost and highlights the box under the pointer; dropping on another box of the same kind pins the dragged item (for text, the unit given by `dragUnit` for the paragraph under the pointer's start) there. Dropping a picture on a box that already holds one swaps them and pins both. A drop that `pinTakes` refuses saves nothing and the item returns. Dropping onto `[data-rest]` removes that item's pin. A pinned item shows a 1px square mark at its box's top-left corner (`data-pinned`).

- [ ] **Step 1: Failing tests** (extend `test-post-layout-view.mjs`): in Content mode, dragging picture `i1` onto the third picture box executes one patch whose parsed layout has `pins.i1 === <that box's id>` and boxes with ids; a swap executes one patch with two pins; dragging a paragraph onto the second text box pins its unit key; a refused drop (out of writing order) executes no patch; dropping a pinned item on `[data-rest]` removes its pin in one patch; a pinned cell has a `[data-pinned]` mark and an unpinned one does not; in Boxes mode a drag never changes a pin; the stored layout never contains any asset reference (assert `parseLayout` on the saved spec does not throw and the string has no `image-` substring).
- [ ] **Step 2:** Run `node scripts/test-post-layout-view.mjs`. Expected: new checks FAIL.
- [ ] **Step 3: Implement** the mode toggle, the ghost and drop targets using pointer events (as the box drags), `save(pinItem(ensureIds(bakeView(layout)), key, boxId))` after checking `pinTakes` on the candidate.
- [ ] **Step 4:** Run `node scripts/test-post-layout-view.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** (`Layout view: drag content between boxes`).

### Task 8: Use on post asks before replacing an arranged layout

**Files:**
- Modify: `studio/lib/postLayoutOps.ts`, `studio/tools/LayoutsTool.tsx` (the Use on post action, near line 440), `scripts/test-layouts-tool.mjs`, `scripts/test-layout-core.mjs`

**Interfaces:**
- Produces: `export function needsConfirm(existingSpec: string | undefined, next: Layout): boolean`: true when `existingSpec` parses and either has pins, or its boxes (kind, x, y, w, h, ignoring `id`) differ from `next`'s boxes. False for no spec, an unparsable spec, or the same boxes. In the tool, when true, `window.confirm('This post\'s layout has been arranged. Replace it? Pins are dropped.')` must be accepted before the draft is patched; declining leaves the post untouched and shows a note.

- [ ] **Step 1: Failing tests.** Pure: `needsConfirm` for no spec, junk spec, identical boxes (false); a pin, a moved box, an added box (true); ids alone do not count. Tool test (extends the existing Use on post test in `scripts/test-layouts-tool.mjs`): stub `window.confirm`; a post with no `layoutSpec` is patched with no prompt; a post with an arranged layout prompts once, declining patches nothing, accepting patches the new spec.
- [ ] **Step 2:** Run both. Expected: new checks FAIL.
- [ ] **Step 3: Implement** and wire into Use on post.
- [ ] **Step 4:** Run `node scripts/test-layout-core.mjs`, `node scripts/test-layouts-tool.mjs`, `node scripts/test-post-layout-view.mjs`, `node scripts/test-schema-shape.mjs`, `node scripts/test-workflows-no-pictures.mjs`. Expected: all pass.
- [ ] **Step 5: Docs and commit.** In the design doc, set Status to built and record the stage gates' outcomes; in `docs/superpowers/specs/2026-12-06-layout-tool-design.md` add a short "Layout view" section pointing at the design. Commit (`Layout view: Use on post asks before replacing; docs`) and push.

**STAGE 3 GATE:** Chris arranges real content on his test post, then checks the preview site matches the view. Deferred (not in this plan): click a box to edit its text in place; phone layouts; lazy paragraph composition.
