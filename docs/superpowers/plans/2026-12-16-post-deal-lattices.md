# Post deal: every lattice, strip controls, header image as a picture box — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Layout view's Deal panel works like the Layouts tool strip (lattice buttons with a default, count steppers, text amount, Loose, Deal), and a post's header image is a real picture box that the deal counts, the view draws and the page fills.

**Architecture:** The header image is injected as a virtual first picture item (`_key: 'header'`, `_header: true`) into the body that `postInventory`, `postCells`, the view and the page all read, so pins, drag and swap work unchanged. `deal()` is not touched; `dealForPost`/`dealCandidates` gain optional overrides. The Deal panel is rebuilt from `studio/tools/ControlStrip.tsx` parts.

**Tech Stack:** TypeScript, React (Sanity Studio v6), Astro 5, esbuild-bundled node tests (`scripts/test-post-deal.mjs`), Playwright view test (`scripts/test-post-layout-view.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-16-post-deal-lattices-design.md`

## Global Constraints

- `deal()` output must not change: existing goldens/tests (`scripts/test-layout-core.mjs`, `scripts/test-post-deal.mjs`) pass unchanged after every task.
- Layouts hold boxes, pins and ids only: no asset refs or text in a saved layout. Edits change only the post's own `layoutSpec`; a kept layout is never touched.
- Studio look: square edges, 1px rules, no transparency; reuse `Row`, `Choice`, `Stepper` from `studio/tools/ControlStrip.tsx` and `btn`/`label` from `studio/tools/ui`.
- Nothing re-deals by itself; candidates are chance, never ranked. The fit test stays the single function `postFits`.
- Default lattice storage key is `rdc.layouts.defaultLattice` (shared with the Layouts tool); fall back to `post`.
- Posts without a layout (or with a layout that has no picture box) render exactly as today, banner included.
- No PR unless Chris asks. Branch: `claude/post-deal-lattices`.
- Setup once: `npm ci` at the repo root and in `studio/`.

## Review Focus

- A `mainImage` with no asset (an empty image object) adds no header item and no phantom picture count.
- A layout with zero picture boxes keeps the banner; the header image is never silently lost.
- The header image never joins a run of body pictures taken by a sketches box (set).
- A pin on `header` whose `mainImage` was later removed is ignored without error; a re-deal keeps a pin on `header` when the header still exists.
- Steppers set below what the post holds produce candidates tagged "doesn't fit", not hidden ones; text stepper cannot reach 0 while the post has words.
- A custom lattice (`latticeDef`) chosen in the panel produces candidates that render and save with their `latticeDef`.
- Candidate thumbnails of different heights all draw from the top of their button (they are currently centred vertically in a stretched button, which looks like a blank band above the shorter ones).

---

### Task 1: Header image as a virtual first picture

**Files:**
- Modify: `src/lib/layout/postFlow.ts` (add `withHeader`, `hasPictureBox`; make `takeSets` skip header items)
- Test: `scripts/test-post-deal.mjs`

**Interfaces:**
- Produces: `withHeader(body: unknown, mainImage: unknown, alt?: string, layout?: Layout | null): unknown` — returns `body` unchanged when `mainImage` has no `asset._ref` string, or when `layout` is given and has no picture box; otherwise a new array `[{...mainImage, _type: 'image', _key: 'header', _header: true, alt}, ...body]`. `hasPictureBox(layout: Layout): boolean` — true if any box is `image` or `video`.
- Consumes: `placedBoxes` (existing).

- [ ] **Step 1: Write failing tests** in `scripts/test-post-deal.mjs` (new `// ---- header image ----` section, using the file's `check`, `blk`, `img`, `words`):
  - `withHeader` adds one first item `{_key:'header', _header:true}`; `postInventory(withHeader([blk('p', words(100))], main)).inventory.image === 1`.
  - `withHeader(body, {_type:'image'})` and `withHeader(body, null)` return the same `body` (strict equal).
  - `withHeader(body, main, 'T', layoutWithOnlyTextBoxes) === body`.
  - On a layout with two picture boxes, `postCells(layout, withHeader([img('a')], main))` puts `header` in the first picture box (by `placedBoxes` order) and `a` in the second.
  - Pin `{header: <second box id>}` swaps them; `pinTakes(layout, body, 'header')` is true.
  - Sets: with a sketches box (`set: 'grid'`, `tiles: 2`) and body `[img('a'), img('b')]` plus header, the set holds `a` and `b`, never `header`.
  - A pin on `header` with no `mainImage`: `postCells` does not throw and the pin is ignored.
- [ ] **Step 2: Run** `node scripts/test-post-deal.mjs` — new checks FAIL (`withHeader` undefined).
- [ ] **Step 3: Implement** both functions in `postFlow.ts`; in `takeSets`, `byItem`/runs treat an item with `_header === true` as a run breaker (`run = null; continue`). Add `withHeader`/`hasPictureBox` to the test's bundle (already exports `postFlow`).
- [ ] **Step 4: Run** `node scripts/test-post-deal.mjs && node scripts/test-layout-core.mjs` — all pass.
- [ ] **Step 5: Commit** `git add src/lib/layout/postFlow.ts scripts/test-post-deal.mjs && git commit -m "Post layouts: header image as a virtual first picture"`

### Task 2: The page fills the header image into the layout

**Files:**
- Modify: `src/pages/blog/[slug].astro` (the banner at line ~91 and the `LayoutPost` call at ~96)
- Modify: `src/components/LayoutPost.astro` (no logic change expected; confirm the header item renders through the existing `picture()` path, alt from `item.alt`)

**Interfaces:**
- Consumes: `withHeader`, `hasPictureBox` from Task 1.
- Produces: on a post with a layout that has a picture box, `LayoutPost` receives `withHeader(post.body, post.mainImage, post.title, postLayout)`; the `blog-hero-img` banner renders only when `!(postLayout && hasPictureBox(postLayout))`.

- [ ] **Step 1: Write the test** as a pure check in `scripts/test-post-deal.mjs`: the banner condition expressed as an exported helper `headerInGrid(layout: Layout | null): boolean` in `postFlow.ts` (`!!layout && hasPictureBox(layout)`), asserted true for a layout with picture boxes, false for null and for a text-only layout.
- [ ] **Step 2: Run** the test — FAIL (`headerInGrid` undefined).
- [ ] **Step 3: Implement** `headerInGrid`; in `[slug].astro` use it for both the banner condition and the `body` passed to `LayoutPost`. The header picture keeps eager loading: `LayoutPost` already makes the first picture cell eager.
- [ ] **Step 4: Verify** `node scripts/test-post-deal.mjs` passes, then `npx astro check` (or `npm run build` if the environment can reach Sanity) shows no new errors; confirm the output page for a layout-less post still contains `blog-hero-img`.
- [ ] **Step 5: Commit** `git add src/pages/blog/[slug].astro src/lib/layout/postFlow.ts scripts/test-post-deal.mjs && git commit -m "Blog page: header image fills the layout's first picture box"`

### Task 3: Deal overrides and real-text measuring

**Files:**
- Modify: `src/lib/layout/dealForPost.ts`, `src/lib/layout/postInventory.ts`, `studio/lib/postDeal.ts`, `studio/lib/measureDom.ts`
- Test: `scripts/test-post-deal.mjs`

**Interfaces:**
- Produces: `postTextChars(body: unknown): number` in `postInventory.ts` (visible characters of all text blocks, zero-width characters excluded, same rule as `visibleLength`); `dealForPost` input gains `inventory?: Inventory`, `amount?: TextAmount`, `loose?: number` (defaults: the post's own, `0`); `dealCandidates(layout, body, lattice, measure, baseSeed, opts?: {inventory?: Inventory; amount?: TextAmount; loose?: number}): Candidate[]`; `measureFromDom(unitPx, types, opts?: {textChars?: number}): Measure` — when `textChars` is given, `textRows` sets that many characters of placeholder text (per box) instead of the amount/seed lines.
- Consumes: existing `deal`, `postFits`.

- [ ] **Step 1: Write failing tests**: `postTextChars` of two blocks of known text equals the sum; `dealForPost` with `inventory: {…,text: 2, image: 3, video: 0}` returns candidates whose `layout.inventory` is exactly that and whose boxes number 5; with `loose: 0` candidates have no `off` boxes; default call is byte-identical to the current output for the same seed (`JSON.stringify` equal to a recorded call without the new options); `dealCandidates` with held boxes keeps them (existing test) when overrides are passed.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** In `dealForPost`, `const {inventory, amount} = postInventory(body)` becomes overridable; pass `loose` to `deal`. In `postDeal.ts` pass `headerFloor: fixed.length ? base?.headerUnits : 0` (a layout with no held boxes needs no header strip floor). In `measureDom.ts` implement the `textChars` option.
- [ ] **Step 4: Run** `node scripts/test-post-deal.mjs && node scripts/test-layout-core.mjs` — pass, goldens unchanged.
- [ ] **Step 5: Commit** `git add -A src/lib/layout studio/lib scripts/test-post-deal.mjs && git commit -m "Post deal: overridable counts, amount and Loose; text measured from the post"`

### Task 4: The counts line says where counts come from

**Files:**
- Modify: `studio/lib/postDeal.ts` (`countsLine`, `countsChanged`)
- Test: `scripts/test-post-deal.mjs`

**Interfaces:**
- Produces: `countsLine(body: unknown): string` returns e.g. `1 picture (header image), 0 in the body, 1299 words` when the body holds a `_header` item, and the existing wording (`2 pictures, 1 video, 431 words`) otherwise; `countsChanged` messages unchanged.

- [ ] **Step 1: Write failing tests** for both wordings, including plurals: a header plus 2 body pictures gives `3 pictures (header image, 2 in the body), 431 words`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** in `countsLine` by counting `_header` items separately from `postInventory`.
- [ ] **Step 4: Run** `node scripts/test-post-deal.mjs` — pass.
- [ ] **Step 5: Commit** `git add studio/lib/postDeal.ts scripts/test-post-deal.mjs && git commit -m "Layout view: counts line names the header image"`

### Task 5: The Layout view draws and moves the header image

**Files:**
- Modify: `studio/components/PostLayoutView.tsx`
- Test: `scripts/test-post-layout-view.mjs`

**Interfaces:**
- Consumes: `withHeader` (Task 1).
- Produces: in the view, `const dealBody = useMemo(() => withHeader(doc.body, doc.mainImage, doc.title), [...])` (for the Deal panel and counts) and `const body = useMemo(() => withHeader(doc.body, doc.mainImage, doc.title, layout), [...])` (everything else: placement, `refs`, pins, drag). `layout` here is `preview ?? saved`, so the definition of `body` moves below it.

- [ ] **Step 1: Write failing Playwright checks** in `scripts/test-post-layout-view.mjs`: mount the view with a post that has `mainImage` and text only, plus a layout with one picture box: the box contains an `img` whose `src` has the header's asset id; with a layout of text boxes only, no header image is drawn. With two picture boxes and one body picture, dragging the header onto the second box swaps them and writes one `layoutSpec` containing `"header"` in `pins` and no asset ref.
- [ ] **Step 2: Run** `node scripts/test-post-layout-view.mjs` — new checks FAIL.
- [ ] **Step 3: Implement** as in Interfaces; `dragUnit(items, …)` and `beginContent` read the augmented `body`, so no other change; make sure `refs` (transparency lookup) picks up the header's asset.
- [ ] **Step 4: Run** the view test and `node scripts/test-post-deal.mjs` — pass.
- [ ] **Step 5: Commit** `git add studio/components/PostLayoutView.tsx scripts/test-post-layout-view.mjs && git commit -m "Layout view: header image is a picture box you can drag"`

### Task 6: The Deal panel gets the strip's controls

**Files:**
- Modify: `studio/components/PostLayoutView.tsx` (`DealPanel`, candidate buttons)
- Create: `studio/lib/dealDefaults.ts` (default lattice and starting counts, pure)
- Test: `scripts/test-post-layout-view.mjs`, `scripts/test-post-deal.mjs`

**Interfaces:**
- Produces in `dealDefaults.ts`: `DEFAULT_LATTICE_KEY = 'rdc.layouts.defaultLattice'`; `startLattice(stored: string | null, available: string[]): string` (stored id if available, else `'post'`); `startCounts(body: unknown): {inventory: Inventory; amount: TextAmount}` (from `postInventory`).
- Consumes: `dealCandidates` with `opts` (Task 3), `measureFromDom(…, {textChars})`, `postTextChars`, `countsLine` (Task 4), `Row`/`Choice`/`Stepper`, `BUILT_IN`/`LATTICES`/`buildLattice`/`cleanLatticeSpec`, `layoutLattice`.

- [ ] **Step 1: Write failing tests.** Pure (`test-post-deal.mjs`): `startLattice('rail', ['post','rail']) === 'rail'`, `startLattice('gone', ['post']) === 'post'`, `startLattice(null, ['post']) === 'post'`; `startCounts` of a 1299-word text-only post returns `text: 4`, `image: 0`. Browser (`test-post-layout-view.mjs`): the panel shows rows Pieces, Lattice, Text amount, Loose and a Deal button; the Lattice row has a button per built-in lattice plus one per custom `latticeDef` document the stub returns; the stored default is pre-selected; choosing Rail then Deal gives four candidates whose `layout.latticeId === 'rail'`; the text stepper has `min` 1 when the post has words; Loose slider value reaches `deal`; candidate buttons' first child starts at the button's top (`getBoundingClientRect().top` of the wireframe within 6px of the button's top) for candidates of unequal height; `Use this` disabled shows the text `Pick a candidate above`; with a saved layout holding a pinned box the Lattice buttons are disabled and a line says the lattice is held by the pinned boxes.
- [ ] **Step 2: Run** both — FAIL.
- [ ] **Step 3: Implement.** Panel state: `latticeId`, `inventory`, `amount`, `loose`, reset from `startCounts(dealBody)` when the body changes (existing `bodyKey` effect). A "Default" button beside the lattice row writes `DEFAULT_LATTICE_KEY`, as `LayoutsTool.makeDefault` does. Custom lattices load with the same `latticeDef` query `LayoutsTool` uses (`cleanLatticeSpec` then `buildLattice`; skip any that fail). `deal()` builds the measure with `{textChars: postTextChars(body) / Math.max(1, inventory.text)}` and calls `dealCandidates(saved, dealBody, lattice, m, seed, {inventory, amount, loose})`; held boxes (`saved` has pins or locked boxes) force `layoutLattice(saved)` and disable the lattice buttons. Candidate `<button>` gets `display:'flex', flexDirection:'column', justifyContent:'flex-start'`. Keep the rest of the panel (counts-changed note, Re-deal, Use this, Deal again, Close) and all existing behaviours.
- [ ] **Step 4: Update the spec**: in `docs/superpowers/specs/2026-12-16-post-deal-lattices-design.md` replace the "header floor of 0 / dead space" constraint with: "the blank band above shorter candidates was vertical centring in stretched buttons; candidates draw from the top." Keep the header floor 0 for fresh deals (Task 3) as harmless.
- [ ] **Step 5: Run** `node scripts/test-post-deal.mjs && node scripts/test-layout-core.mjs && node scripts/test-post-layout-view.mjs` — all pass.
- [ ] **Step 6: Commit** `git add studio/components/PostLayoutView.tsx studio/lib/dealDefaults.ts scripts docs/superpowers/specs/2026-12-16-post-deal-lattices-design.md && git commit -m "Layout view: Deal panel with lattice buttons, counts, text amount and Loose"`

### Task 7: Every lattice renders on the page and in the view

**Files:**
- Test: `scripts/test-post-deal.mjs`

- [ ] **Step 1: Write the check**: for each of `mobile, six, rail, room, post`, `dealForPost` for a post of 2 pictures, 1 embed and 431 words (and the header image) returns four candidates; every candidate has `fits === true` for at least one of 3 base seeds per lattice, `postCells(candidate.layout, body).units === LATTICES[id].widthUnits`, and every cell's `grid-column` stays within `1/span units`.
- [ ] **Step 2: Run** `node scripts/test-post-deal.mjs`. If a lattice fails (Gerstner and Rail are the likely ones), fix in `dealForPost`/`postFlow` only where the failure is in post placement, keeping `deal()` output unchanged; otherwise report the failing lattice and counts to Chris rather than special-casing.
- [ ] **Step 3: Run** all three test scripts — pass.
- [ ] **Step 4: Commit** `git add scripts/test-post-deal.mjs src && git commit -m "Post deal: every built-in lattice places and fits"`

---

Self-review against the spec: goals 1–2 (Task 6), 3 (Tasks 1, 2, 5), 4 (Task 3), 5 (Task 4), 6 (Task 6); non-goals untouched (no sets work beyond keeping the header out of runs); constraints: held boxes lock the lattice (Task 6), header floor (Task 3), `postFits` unchanged. The spec's testing section is covered by Tasks 1, 3, 6, 7 and the view test; the browser check of the Brand Identity post is part of Task 5's mounted checks with a 1299-word fixture.
