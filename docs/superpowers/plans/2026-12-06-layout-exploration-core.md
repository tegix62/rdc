# Layout Exploration Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Studio tool, "Layouts", where Chris counts the pieces he needs, picks a lattice, and deals a wall of layouts on it, then keeps the ones he likes. Placeholder content only.

**Architecture:** Pure TypeScript in `src/lib/layout/` (lattices, seeded dealer, shared renderer, baseline fitting) with no DOM except the baseline module. The Studio tool imports it, as Studio already imports `src/lib/rowText` and `rowShapes`. All geometry is in whole lattice units, converted to pixels only at render time.

**Tech Stack:** TypeScript, esbuild (tests bundle TS and run it in Node, the way `scripts/test-gather-styles.mjs` does), Playwright (browser tests, already used in `scripts/test-*.mjs`), React and `@sanity/ui` in `studio/`.

**Spec:** `docs/superpowers/specs/2026-12-06-layout-tool-design.md`, and the research in `docs/superpowers/specs/2026-12-06-gerstner-twen-grid-notes.md`.

**Scope.** This is plan 1 of 3. The spec covers three separable things; each plan ships working software:
1. This plan: the exploration core (inventory, lattices, dealer, wall, keep). Placeholder content, no client data.
2. Later: the manual canvas (per-edge snapping, lock levels, lattice editor, frames and breakpoints, flow regions, reference underlay, the Own type styles editor).
3. Later: room integration. Depends on branch `claude/lucid-cannon-67gz2e` merging (room spec in D1, admin Functions behind Cloudflare Access, real content filling the inventory).

## Global Constraints

- No AI hand in the design: the dealer is seeded chance over Chris's lattice and inventory. It never scores, ranks or chooses a layout.
- Interface: hard square edges, 1px rules and boxes, opaque 1px selection or inverted fill, compact, no rounded pills, nothing "with gaps". **No transparency anywhere** (no opacity, rgba, alpha). Solid ink and flat grey `#b8b8b8` only.
- Private client material never in the public Sanity dataset or a public bucket. This plan stores only role-bound specs with placeholder content, never asset ids (enforced by a test).
- Studio's JavaScript is public: no secrets, no tokens in the bundle.
- Node `>=22.23.4`. Open PRs only when Chris asks.
- Guides: a left-edge guide line starts at x; a right-edge guide line ends at x (starts at x-1px); where one layer's end and another's start coincide, draw one line.
- Baseline fitting must be proven by measurement: probe plus an independent glyph-pixel scan, failing if any non-overlapped line is more than 0.5 px off a grid line.
- Mobile lattice: 58 by 58 unit square, layers of 2 to 6 columns, 2-unit gaps (column widths 28, 18, 13, 10, 8), header strip above the square, 10 px unit in the trial.
- Dealer rules: no text over text; text never narrower than 120 px (13 units at 10 px, and Mobile text uses layers of 2 to 4 columns only); counts are exact and the page grows; a piece that cannot fit is reported, never silently dropped; Video appears only when counted; Loose breaks (overlap of pictures, sideways nudge) only at 0.6 and above and every off-lattice box is marked `off`.

## Review Focus

- An inventory of all zeros, or header only: a one-screen empty layout, no crash, no NaN (Task 3).
- A very large inventory (60 images, 40 text blocks): the page grows, the dealer terminates, every piece is placed (Task 3).
- Text whose measured height is 0 or absurdly large (empty string, one very long word): at least 2 rows, no overflow past the page (Task 3).
- The same seed on different machines: text metrics differ, so a layout is not reproducible from a seed alone; Keep stores the full box list, and it round-trips unchanged (Tasks 3 and 6).
- Mirror and flip: they change the view only, never the stored layout (Task 5).

---

## File Structure

- `src/lib/layout/types.ts`: all shared types (below).
- `src/lib/layout/rng.ts`: `mulberry32`.
- `src/lib/layout/lattices.ts`: `columnLayer`, `trackLayer`, the three lattices, `guideLines`.
- `src/lib/layout/deal.ts`: the dealer.
- `src/lib/layout/baseline.ts`: browser-only calibration and per-element fitting (`fitBaselines`).
- `src/lib/layout/render.ts`: `renderLayout`, `typeStyles`.
- `src/lib/layout/spec.ts`: `assertNoAssetRefs`, `serializeLayout`, `parseLayout`.
- `studio/schemaTypes/layout.ts`: the `layout` document type, registered in `studio/schemaTypes/index.ts`.
- `studio/tools/LayoutsTool.tsx` and `studio/lib/layoutsModel.ts` (state, no React): the tool, registered in `studio/sanity.config.ts` next to `bulkSketchTool`.
- `scripts/test-layout-core.mjs` (Node), `scripts/test-layout-browser.mjs` (Playwright), `.github/workflows/test-layout.yml`.

## Shared types (`src/lib/layout/types.ts`)

```ts
export type Kind = 'head' | 'text' | 'image' | 'video' | 'sketches'
export interface Inventory { head: number; text: number; image: number; video: number; sketches: number } // sketches = number of tiles
export type TextAmount = 'little' | 'some' | 'lots'
export interface ColumnLayer { count: number; colUnits: number; gapUnits: number }
export interface Lattice {
  id: 'mobile' | 'six' | 'rail'; name: string; unitPx: number
  widthUnits: number            // 58
  headerUnits: number           // header strip above the body
  squareUnits: number | null    // body repeats in squares of this height (+ gapUnits) when set
  layers: ColumnLayer[]         // for rail: one layer per track via trackLayer
  starts: number[]; ends: number[]  // every column start and end, in units, ascending, deduped
}
export interface Box {
  kind: Kind; x: number; y: number; w: number; h: number   // units, relative to the body origin (header strip is y < headerUnits)
  layer: number; cols: number                              // layer index used, columns spanned
  rows?: number; caption?: { rows: number }; tiles?: number
  off?: boolean                                            // deliberately off the lattice (Loose >= 0.6)
}
export interface Layout {
  v: 1; latticeId: Lattice['id']; seed: number; loose: number; amount: TextAmount
  inventory: Inventory; boxes: Box[]; headerUnits: number; heightUnits: number
  unplaced: Partial<Record<Kind, number>>
}
export interface Measure {   // injected so the dealer is testable in Node; the Studio implements it with real text
  textRows(widthUnits: number, cols: number, amount: TextAmount, seed: number): number
  headRows(widthUnits: number, sizeRows: number): number
  captionRows(widthUnits: number): number
}
```

---

### Task 1: Seeded random and the inventory

**Files:**
- Create: `src/lib/layout/types.ts`, `src/lib/layout/rng.ts`, `scripts/test-layout-core.mjs`

**Interfaces:**
- Produces: the types above; `mulberry32(seed: number): () => number` (in [0,1)); `normalizeInventory(raw: Partial<Inventory>): Inventory` (clamps each count to an integer in 0..60, sketches 0..60, missing = 0).

- [ ] **Step 1: Write the failing tests** in `scripts/test-layout-core.mjs` (copy the esbuild-bundle-and-import harness and `check()` helper from `scripts/test-gather-styles.mjs`; bundle `src/lib/layout/*.ts`). Tests: `mulberry32(7)` twice gives the same 5 numbers; two seeds differ; `normalizeInventory({image: -3, text: 2.7, sketches: 999})` equals `{head:0,text:2,image:0,video:0,sketches:60}`.
- [ ] **Step 2: Run** `node scripts/test-layout-core.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `types.ts`, `mulberry32` (the standard algorithm) and `normalizeInventory`, both in `rng.ts`.
- [ ] **Step 4: Run** the test. Expected: all `ok`.
- [ ] **Step 5: Commit** `git add src/lib/layout scripts/test-layout-core.mjs && git commit -m "layout: types, seeded random, inventory"`.

### Task 2: Lattices and guide lines

**Files:**
- Create: `src/lib/layout/lattices.ts`
- Test: `scripts/test-layout-core.mjs`

**Interfaces:**
- Consumes: `Lattice`, `ColumnLayer` (Task 1).
- Produces: `columnLayer(count: number, widthUnits?: number, gapUnits?: number): ColumnLayer` (throws if not whole); `trackLayer(widths: number[], gapUnits: number): {starts:number[]; ends:number[]}`; `LATTICES: Record<Lattice['id'], Lattice>`; `guideLines(l: Lattice): {pos: number; mark: 'start' | 'end' | 'both'}[]` (ascending, one per distinct position; `both` where a start and an end coincide); `guidePx(g, unitPx): number` (start and both: `pos*unitPx`; end: `pos*unitPx - 1`).

- [ ] **Step 1: Write the failing tests.** `columnLayer(n)` for n = 2..6 gives colUnits `28,18,13,10,8` and `n*col + (n-1)*2 === 58`; `columnLayer(7)` throws. Mobile `starts`/`ends` union equals the 22 edges `0,8,10,12,13,15,18,20,22,24,28,30,34,36,38,40,43,45,46,48,50,58` (starts and ends together). Six has 6 columns of 8 units. Rail tracks are `4,12,8,8,8,8` units with 2-unit gaps, summing to 58. `guideLines(mobile)` marks units 10 and 48 as `both`. `guidePx` for an `end` at unit 8, unitPx 10 is 79; for a `start` at 10 is 100.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** in `lattices.ts`. Mobile: layers 2 to 6 (layer 1 is the full width, a span not a layer), `headerUnits: 10`, `squareUnits: 58`, `unitPx: 10`. Six and Rail: `headerUnits: 10`, `squareUnits: null`, `unitPx: 10`. Rail from `trackLayer([4,12,8,8,8,8], 2)`.
- [ ] **Step 4: Run** the test. Expected: all `ok`.
- [ ] **Step 5: Commit** `git commit -m "layout: lattices (Mobile, Six, Rail) and guide lines"`.

### Task 3: The dealer

**Files:**
- Create: `src/lib/layout/deal.ts`
- Test: `scripts/test-layout-core.mjs`

**Interfaces:**
- Consumes: `LATTICES`, `Measure`, `mulberry32`, `normalizeInventory`.
- Produces: `deal(input: {lattice: Lattice; inventory: Inventory; seed: number; loose: number; amount: TextAmount; measure: Measure}): Layout`. Deterministic for equal input.

Behaviour the code must have (each is a test below): pieces are headers first (in the header strip, `y < headerUnits` region grows to fit them, plus a 2-unit gap), then images, text, video and one sketches block shuffled by seed. A box spans `cols` whole columns of one layer, so `x` and `x+w` are lattice starts/ends. On a lattice with `squareUnits`, a box's top is a row start of its own layer (a picture spanning k columns spans exactly k rows, so it is square; Loose >= 0.6 may use 4:3 or 3:4, marked `off`); candidates are ordered by lowest top with a bonus for a top already used; the best-fitting width range is tried first and the rest are fallbacks. Text: layers 2 to 4 only, width >= 13 units (120 px), height at least 2 rows. Sketches: one block of 8-unit tiles on the 6-column layer. If no candidate fits, the piece goes to `unplaced`.

- [ ] **Step 1: Write the failing tests** (property tests over 200 seeds each, with a fake `measure` returning fixed rows):
  - exact: inventory `{head:1,text:6,image:3,video:1,sketches:12}` on every lattice places every piece (`unplaced` empty) for 200 seeds.
  - on the Mobile lattice every non-header box has `x` in starts and `x+w` in ends (0 violations), every `image` has `w === h` at `loose` 0, and every box `y`/`h` is an integer.
  - no two boxes overlap (rectangles including caption rows) at `loose` 0.3, for all lattices; text-on-text overlap never occurs at any `loose` in {0, .3, .6, 1}.
  - every `text` box on Mobile has `layer` index for 2 to 4 columns and `w >= 13`.
  - `loose` 0 and 0.3 produce no box with `off: true`; `loose` 1 may produce some, and every box that leaves the lattice has `off: true`.
  - determinism: `deal` twice with the same input deep-equals; a different seed differs.
  - Review Focus: all-zero inventory returns `boxes: []` and `heightUnits >= headerUnits + 58` without NaN; `{head:1}` only returns one header box; inventory `{image:60, text:40}` terminates (finishes under 2 seconds) with `unplaced` empty and `heightUnits > 58 * 3`; a `measure` returning 0 rows still gives text `h >= 2`.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement `deal`.** Write it from the behaviour above (the live trial at https://claude.ai/artifact/7XpNVPAowZpLQcfBXzHLEA shows what each lattice should look like; its source is throwaway and not in the repo). One skyline in unit buckets; the same code path serves all three lattices (for lattices without `squareUnits`, tops are the current skyline in whole units).
- [ ] **Step 4: Run** the test. Expected: all `ok`.
- [ ] **Step 5: Commit** `git commit -m "layout: seeded dealer with the trial's rules"`.

### Task 4: Baseline fitting in the browser

**Files:**
- Create: `src/lib/layout/baseline.ts`, `scripts/test-layout-browser.mjs`

**Interfaces:**
- Produces: `calibrate(root: HTMLElement, unitPx: number): number` (offset in px of the body text's baseline inside its line box, reduced mod `unitPx`; call after `document.fonts.ready`); `fitBaselines(root: HTMLElement, unitPx: number, offset: number, scale: number): void` (for each `[data-fit]` element, shifts it by whole fractions so its first baseline lands on a grid line).

- [ ] **Step 1: Write the failing test** in `scripts/test-layout-browser.mjs` (Playwright, the pattern of `scripts/test-gather.mjs`): render a fixture with a header at three sizes, a two-column text block, a caption, on a 10 px unit and on a 16 px unit; after `fitBaselines`, measure the first baseline of every `[data-fit]` element with an inline zero-height probe (expected within 0.5 px of a grid line), and independently scan a screenshot for the bottom edge of capital letters (expected within 0.6 px). Also: calibrating before fonts load, then after, gives different offsets and `fitBaselines` with the late one passes.
- [ ] **Step 2: Run** `node scripts/test-layout-browser.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the two functions with the probe technique: insert `<i style="display:inline-block;width:0;height:0">` as the element's first child, read its bottom against the element top divided by `scale`, remove it; shift to the nearest line within +/- unit/2 using `position: relative; top`.
- [ ] **Step 4: Run** the test. Expected: all `ok`, worst deviation printed.
- [ ] **Step 5: Commit** `git commit -m "layout: baseline calibration and fitting, measured"`.

### Task 5: The shared renderer and the type switch

**Files:**
- Create: `src/lib/layout/render.ts`
- Test: `scripts/test-layout-core.mjs` (jsdom, already a devDependency), `scripts/test-layout-browser.mjs`

**Interfaces:**
- Consumes: `Layout`, `Lattice`, `guideLines`, `guidePx`.
- Produces: `typeStyles(source: 'site' | 'own', own?: TypeStyles): TypeStyles` where `TypeStyle = {family: string; sizePx: number; leadingUnits: number; weight: number; caps: boolean; trackingEm: number}` and `TypeStyles = Record<'display'|'headline'|'deck'|'body'|'caption', TypeStyle>`; `renderLayout(layout: Layout, lattice: Lattice, opts: {types: TypeStyles; vals?: boolean; guides?: boolean; baseline?: boolean; mirror?: boolean; flip?: boolean}): string` (an HTML string; one absolutely positioned element per box, guides as 1px lines, `vals` replacing text with flat bars).

- [ ] **Step 1: Write the failing tests.** In jsdom: a layout renders one element per box with `left/top/width/height` equal to unit values times `unitPx`; `guides: false` emits no guide elements; guides at a `both` position render one line; no output contains `opacity`, `rgba` or `alpha`; `mirror` and `flip` change only a wrapper transform, and the `Layout` object passed in is deep-equal before and after (Review Focus). `typeStyles('site')` has body leading a whole number of units. In the browser test: switching `'site'` to `'own'` keeps every box's bounding rect identical.
- [ ] **Step 2: Run** both tests. Expected: FAIL.
- [ ] **Step 3: Implement** `render.ts`. Site styles come from the tokens in `src/styles` (read the real body and heading values; the plan does not repeat them). The `own` list is passed in; the tool ships only plainly placeholder styles.
- [ ] **Step 4: Run** both tests. Expected: all `ok`.
- [ ] **Step 5: Commit** `git commit -m "layout: shared renderer and type-source switch"`.

### Task 6: Saving layouts, privately safe

**Files:**
- Create: `src/lib/layout/spec.ts`, `studio/schemaTypes/layout.ts`
- Modify: `studio/schemaTypes/index.ts`
- Test: `scripts/test-layout-core.mjs`, `scripts/test-layout-schema.mjs` (the shape of `scripts/test-rooms-schema.mjs` on the rooms branch)

**Interfaces:**
- Produces: `serializeLayout(l: Layout): string`; `parseLayout(s: string): Layout` (throws on `v !== 1` or missing fields); `assertNoAssetRefs(l: Layout): void` (throws if any string value in the layout looks like a Sanity asset id, `image-`, `file-`, or an R2 key); the `layout` document type with fields `title`, `latticeId`, `spec` (a text field holding the serialized JSON).

- [ ] **Step 1: Write the failing tests.** `parseLayout(serializeLayout(x))` deep-equals `x` for a dealt layout (Review Focus: a kept layout is the full box list, never re-dealt from the seed); `parseLayout('{"v":2}')` throws; `assertNoAssetRefs` throws for a layout with `caption: {rows: 2, text: 'image-abc123-800x600-jpg'}`-style data and passes for dealt layouts. Schema test: the `layout` type is registered in `studio/schemaTypes/index.ts` and has the three fields.
- [ ] **Step 2: Run** both tests. Expected: FAIL.
- [ ] **Step 3: Implement** both modules and register the type.
- [ ] **Step 4: Run** both tests. Expected: all `ok`.
- [ ] **Step 5: Commit** `git commit -m "layout: save format, privacy guard, Sanity layout type"`.

### Task 7: The Layouts tool in Studio

**Files:**
- Create: `studio/lib/layoutsModel.ts`, `studio/tools/LayoutsTool.tsx`
- Modify: `studio/sanity.config.ts:145` (add `layoutsTool` to `tools`)
- Test: `scripts/test-layout-core.mjs` (the model), a Studio type-check

**Interfaces:**
- Consumes: everything above.
- Produces: `layoutsModel.ts` exports `initialState(): State` and `reduce(state: State, action: Action): State` with `State = {lattice: Lattice['id']; inventory: Inventory; loose: number; amount: TextAmount; wall: Layout[]; selected: number; sketches: number; view: {baseline: boolean; columns: boolean; values: boolean; mirror: boolean; flip: boolean}; kept: Layout[]}` and `Action` covering: `setLattice`, `step` (`kind`, `delta`; sketches step 4), `setLoose`, `setAmount`, `deal` (carries the new wall), `select`, `toggle` (view key), `keep`, `unkeep`. A real `Measure` built from a hidden DOM element (`measureFromDom(unitPx)`) lives in `LayoutsTool.tsx`.

- [ ] **Step 1: Write the failing tests** for `reduce`: stepping Header below 0 stays 0; Sketches steps by 4; `setLattice` clears the wall; `toggle` of `mirror` does not touch `wall`, `selected` or `kept`; `keep` appends the selected layout (a copy); `unkeep` removes it. Review Focus: a deal with the all-zero inventory yields a wall of empty layouts, never an exception.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** the reducer, then the tool: the inventory row (Header, Text, Image, Video, Sketches, each with minus and plus), lattice buttons (Mobile, Six, Rail), Text amount buttons, the Loose slider (0 to 100), a Deal button, the wall of values-mode thumbnails (172 px wide, uneven heights allowed), the working pane (Baseline, Columns, Values, Mirror, Flip, Keep), the kept strip, a per-layout Type switch (Site or Own placeholder). Interface per the Global Constraints. Keep saves a `layout` document through the signed-in `useClient`, as `BulkSketchTool.tsx` does (no token).
- [ ] **Step 4: Run** the test and `cd studio && npx tsc --noEmit`. Expected: tests `ok`, no type errors.
- [ ] **Step 5: Commit** `git commit -m "layout: the Layouts tool in Studio"`.

### Task 8: CI and the acceptance check

**Files:**
- Create: `.github/workflows/test-layout.yml`
- Test: the whole suite

- [ ] **Step 1: Add the workflow**, copying `.github/workflows/test-gather.yml`'s structure: it runs on push to `src/lib/layout/**`, `studio/tools/LayoutsTool.tsx`, `studio/lib/layoutsModel.ts`, `scripts/test-layout-*.mjs`, and runs `node scripts/test-layout-core.mjs`, `node scripts/test-layout-schema.mjs`, `node scripts/test-layout-browser.mjs`.
- [ ] **Step 2: Run all three tests locally.** Expected: every line `ok`.
- [ ] **Step 3: Acceptance (Chris).** Open the Layouts tool in a Studio build, count a real inventory, deal on Mobile, Six and Rail, and compare against the reference pages. He judges; the plan is complete when he can find a layout he would use. Record his verdict in the spec's Stage 0 section.
- [ ] **Step 4: Commit** `git commit -m "layout: CI workflow"`.

---

## Self-Review

- **Spec coverage.** In this plan: success marker (Task 8 acceptance), lattice as stack of layers and the Gerstner construction (Task 2), picker buttons (Task 7), inventory (Tasks 1, 3, 7), dealer rules and Loose (Task 3), exact counts and a growing page (Task 3), guides rule (Tasks 2 and 5), baseline proof (Task 4), type switch (Task 5), mirror and flip (Tasks 5 and 7), no transparency (Tasks 5 and 7), no asset ids (Task 6), kept variants (Tasks 6 and 7). **Deliberately not here** (plans 2 and 3): per-edge snapping and lock levels, lattice editing, frames and breakpoints, flow regions, reference underlay, room integration, the Own style editor, Twen and remeasured Channels (needs a primary source), the fill-the-fields dealer.
- **Gaps accepted.** The Own type styles are placeholders in this plan; Chris defines real ones in plan 2.
- **Type consistency.** `Layout`, `Box`, `Inventory`, `Measure`, `Lattice` are defined once in the shared types and used by name throughout.
- **Proportion.** About a third the length of the program it describes; code appears only as types, signatures and test assertions.
