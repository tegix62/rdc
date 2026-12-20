# Page builder and layout as one: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the page builder and the layout engine one experience: a page opens in its Layout view looking as it
does on the site (the media rows are the first deal), Shuffle deals only the boxes you pick around everything else,
each deal floats as a thumbnail, one tray holds the controls, both Add menus come from one list of blocks, and the
Layouts tool stops being a separate tool.

**Architecture:** Storage does not change: `sections[]` (or a post's `body`) holds content and `layoutSpec` holds
placement, as now. The dealer does not change: Shuffle is today's `dealForPost` call with every unpicked box passed as
`fixed`. What changes is the way in (Layout first), the starting state (a page with no layout is drawn as its blocks
in order, `stackLayout`), what Shuffle holds (the unpicked boxes, not Keep), a session-only strip of deals, the tray,
and one block list (`src/lib/blocks.ts`).

**Tech Stack:** Astro site, Sanity Studio v3 (React, TypeScript), Node test scripts (`scripts/test-*.mjs`, esbuild
bundles, Playwright with a stubbed Sanity for Studio views).

**Spec:** `docs/superpowers/specs/2026-12-20-page-builder-and-layout-as-one-design.md` (read it, and the two 18 Dec
designs it names, before starting). The interactive mockup Chris approved the direction from is board R3-01 of the
"Layout view: editor mockups" canvas; it is a sketch of the feel, not of the code, and its dealer is a stand-in.

## Global Constraints

- Read `CLAUDE.md` first. Its "One layout across the site" rules and its look rules apply: two fonts (Inter Tight,
  Gothic A1), navy, ink, white, light gray plus one alert red, square corners, no transparency, no gray text, no dots
  in copy.
- Chris's words only: the Layout view, the Page tab, Add a box, Text, Image, Video, Mosaic, Gather, Shuffle,
  Select all, Grid, Zoom out, the grids Gerstner, Six, Tufte. No new names; if something needs one, ask.
- **Do not change `src/lib/layout/deal.ts`, `dealForPost.ts`, `lattices.ts` or `rng.ts`.** Chris likes what the dealer
  gives. No new rules, weights or scoring. If a task seems to need a dealer change, stop and ask.
- `layoutSpec` holds boxes and counts only, never an asset reference (`assertNoAssetRefs`, `src/lib/layout/spec.ts`).
- `node scripts/test-goldens.mjs` passes unchanged after every task. Never re-record the goldens.
- A page with no saved layout renders exactly as before on the site (`SectionsOrLayout.astro` is not changed).
- Rooms are not changed (their Lines and Keep stay).
- Do not merge, deploy or open a PR. Commit on your branch and push it.
- Follow the finishing rule in `docs/superpowers/specs/2026-12-18-one-layout-across-the-site-design.md` ("How a chat
  finishes"): stop at the last task's checks and report once, in its three piles.

## Review Focus

1. Opening the Layout view must write nothing, now that every page opens on it. (Task 3 test.)
2. Undo after the first change on a page with no layout returns to no layout at all (`layoutSpec` unset). (Task 3.)
3. A block added or removed in the Page tab after a layout was saved is still drawn, never dropped; a removed block
   leaves no empty box. (Task 3.)
4. Shuffle with boxes picked: every unpicked box is identical before and after, to the unit, and a pinned unpicked box
   keeps its pin. (Task 4 test.) Shuffle with nothing picked writes nothing.
5. Picking a deal from the strip is one Undo step, like any other change. (Task 5.)
6. Grid drawn behind the boxes must not take clicks or drags from them. (Task 6.)
7. Documents that are not pages still open on their form. (Task 2.)

---

### Task 1: One list of blocks

**Files:**
- Create: `src/lib/blocks.ts`
- Create: `scripts/test-blocks.mjs` (esbuild-bundle pattern of `scripts/test-layout-sets.mjs`)
- Modify: `src/lib/layout/pageBody.ts` (`NewKind`, `newItem` read the list)
- Modify: `studio/lib/blockMenu.ts` (`ADDABLE_BLOCKS` derived; `layoutSection` into `RETIRED_BLOCKS`)
- Modify: `studio/components/PostLayoutView.tsx` (the Add a box choices map `ADD_CHOICES`; Gather adds a box the way
  Mosaic does)
- Modify: `studio/schemaTypes/page.ts` (its `sections` list gains `{type: 'gridSection'}`: today a page, the home page
  included, cannot hold the Mosaic block at all, though the Layout view's Add a box can put one there)
- Modify: `scripts/test-studio-lib.mjs` (the expected `ADDABLE_BLOCKS`)
- Modify: `CLAUDE.md` (one line under "One layout across the site")

**Interfaces:**
- Produces:
  - `export type AddId = 'text' | 'image' | 'video' | 'mosaic' | 'gather'`
  - `export interface AddChoice {id: AddId; label: string; type: string}`
  - `export const ADD_CHOICES: AddChoice[]`, in this order and with these labels and types:
    Text `textSection`, Image `mediaRowSection`, Video `mediaRowSection`, Mosaic `gridSection`, Gather `gatherSection`
  - `export const PAGE_BLOCK_TYPES: string[]`: every type a page's or case study's `sections` may hold:
    `videoHeroSection`, `mediaRowSection`, `textSection`, `statCalloutSection`, `achievementsSection`,
    `aestheticRangeSection`, `gridSection`, `gatherSection`, `layoutSection`
  - `export function newBlock(id: AddId, isPost: boolean): {item: any; key: string}` (today's `newItem` moved here,
    plus Gather: `{_type: 'gatherSection', _key, pieces: [], openFirst: true, side: 'left'}`)
  - `pageBody.ts` keeps `newItem` and `NewKind` as `newBlock` and `AddId` re-exported, so existing callers still work.
  - `blockMenu.ts`: `ADDABLE_BLOCKS` = the unique `type`s of `ADD_CHOICES` in order:
    `['textSection', 'mediaRowSection', 'gridSection', 'gatherSection']`; `RETIRED_BLOCKS` = `['layoutSection']`.

- [ ] **Step 1: Write the failing test** `scripts/test-blocks.mjs`:
  - `ADD_CHOICES.map(c => c.label)` equals `['Text', 'Image', 'Video', 'Mosaic', 'Gather']`.
  - every `ADD_CHOICES[i].type` is in `PAGE_BLOCK_TYPES`.
  - for each type in `PAGE_BLOCK_TYPES`: the text of `studio/schemaTypes/page.ts` and of
    `studio/schemaTypes/caseStudy.ts` contains `{type: '<type>'}`, and `src/components/Sections.astro` contains
    `case '<type>'`.
  - `newBlock(c.id, false).item._type === c.type` for every choice; image's `items[0]._type === 'mediaImage'`, video's
    `items[0]._type === 'mediaVideo'`; `newBlock('text', true).item._type === 'block'`; two calls give different keys.
  - `newItem === newBlock` through `pageBody.ts`.
- [ ] **Step 2: Run it and see it fail:** `node scripts/test-blocks.mjs`. Expected: build error, `blocks.ts` missing.
- [ ] **Step 3: Implement** `src/lib/blocks.ts`, add `{type: 'gridSection'}` to the page schema's `sections` list (after
  `aestheticRangeSection`, as in the case study), then point `pageBody.ts`, `blockMenu.ts` and the Layout view's Add a box
  list at it. The Layout view's list is `ADD_CHOICES.map(c => [c.id, c.label])`; a Gather box is a picture box, as a
  Mosaic's is. Update `test-studio-lib.mjs`'s expected `ADDABLE_BLOCKS` to the array above and its retired check to
  `['layoutSection']`.
- [ ] **Step 4: Add to `CLAUDE.md`** under "One layout across the site": "A new kind of block is three things: an entry
  in `src/lib/blocks.ts`, its type in the page and case study `sections` lists, and a case in `Sections.astro`.
  `node scripts/test-blocks.mjs` checks all three."
- [ ] **Step 5: Verify:** `node scripts/test-blocks.mjs`, `node scripts/test-studio-lib.mjs`,
  `node scripts/test-layout-view-pages.mjs`, `node scripts/test-goldens.mjs`. Expected: all pass.
- [ ] **Step 6: Commit** `One block list: the page builder and the Layout view offer the same blocks`.

### Task 2: The Layout view is how a page opens

**Files:**
- Modify: `studio/structure.ts` (`defaultDocumentNode`; its comment)
- Modify: `scripts/test-studio-lib.mjs` (a test with a fake `S`)

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: for `blogPost`, `caseStudy` and `page`, views in this order: `S.view.component(PostLayoutView).id('layout')
  .title('Layout')`, then `S.view.form().title('Page')`. Every other type: `S.document()` unchanged.

- [ ] **Step 1: Write the failing test** in `test-studio-lib.mjs`: a fake `S` whose `document().views(v)` returns `v`,
  `view.form()` and `view.component(c)` return chainable objects recording `id` and `title`. Assert for `caseStudy`,
  `page`, `blogPost`: two views, the first with id `layout` and title `Layout`, the second a form titled `Page`. Assert
  for `siteSettings`, `contactForm`, `layout`: no views set.
- [ ] **Step 2: Run it, see it fail** (the form is first today).
- [ ] **Step 3: Implement** the order change and the title; rewrite the comment above `defaultDocumentNode` to say the
  Layout view is the way a page opens (Chris, 20 Dec) and the Page tab keeps title, slug, SEO and the block list.
- [ ] **Step 4: Verify:** `node scripts/test-studio-lib.mjs`; build the Studio (`cd studio && npm run build`).
  Expected: pass, build succeeds.
- [ ] **Step 5: Commit** `A page opens on its Layout view; the form is the Page tab`.


### Task 3: The media rows are the first deal

**Files:**
- Modify: `src/lib/layout/pageBody.ts` (add `stackLayout`)
- Create: `scripts/test-layout-stack.mjs`
- Modify: `studio/components/PostLayoutView.tsx` (`PagePanel` and the view's `layout`, `save`, Undo)
- Modify: `scripts/test-layout-view-pages.mjs`, `scripts/test-post-layout-view.mjs` (the opt-in checks become the new
  behaviour)

**Interfaces:**
- Consumes: `postPieces`, `textRows`, `postCells`, `parsePostLayout` (`src/lib/layout/postFlow.ts`); `buildLattice`,
  `LATTICES` (`lattices.ts`); `serializeLayout` (`spec.ts`); `sectionsToBody` (`pageBody.ts`).
- Produces: `export function stackLayout(body: unknown, latticeId: string): Layout` in `pageBody.ts`: one box per piece
  of `postPieces(body)`, in order, each the lattice's full width, stacked top to bottom from `headerUnits` with the
  lattice's gap between them, so the page looks as the site draws it. Heights:
  - text: as tall as `textRows` says at that width;
  - a media row (or any picture block): the height its row of pictures has at that width, side by side with the row's
    gap, each picture at its real shape. A picture's shape comes from its asset reference
    (`image-<id>-<w>x<h>-<ext>`); with no file or no size, 3:2. A video is 16:9;
  - any other block (Mosaic, Gather, stat callout...): the height it has today on the site at that width if the
    block's own code gives one, else 3:2 of the width;
  - no pins (reading order already puts each piece in its own box); `seed: 0`, `loose: 0`, `amount: 'some'`,
    `inventory` counted from the boxes.

- [ ] **Step 1: Write the failing test** `scripts/test-layout-stack.mjs`:
  - a page of a text section, a media row of two images (asset refs `image-a-1600x2000-jpg`, `image-b-1600x2000-jpg`,
    so 4:5) and a Mosaic block (through `sectionsToBody`): 3 boxes, every `x === 0` and `w === 58` on `six`, `y`
    strictly increasing, no two overlapping; the media row box's height matches two 4:5 pictures side by side at that
    width (within one unit); `postCells(layout, body).rest.length === 0`, and cell `i` holds piece `i`.
  - the same media row with one picture `image-c-1920x1080-jpg`: its box is 16:9 of the width (within one unit).
  - a post body of two paragraphs, an image, one paragraph: 3 boxes (text, image, text), same checks.
  - an empty body: 0 boxes, and `parsePostLayout(serializeLayout(l))` still parses.
  - every result passes `assertNoAssetRefs`.
  - Review Focus 3: a layout saved for 3 blocks, then a 4th block added to the body: `postCells` puts the 4th in `rest`
    (drawn below, not dropped); a layout saved for 3 blocks with the 2nd removed: no cell is drawn empty.
- [ ] **Step 2: Run it, see it fail** (`stackLayout` missing).
- [ ] **Step 3: Implement `stackLayout`.**
- [ ] **Step 4: Change the Layout view.** With no saved layout the view shows `stackLayout(body, grid)` and writes
  nothing. There is no preview state any more: remove "Use this layout" and "Not on the page yet", and the automatic
  first deal on opening. The first drag, resize, Shuffle or Add a box on such a page saves `stackLayout` with that
  change applied. Undo of that first save unsets `layoutSpec`. The button that clears a layout stays, under More,
  with its current label. A blank page still opens on its empty grid.
- [ ] **Step 5: Update the browser tests.** In `test-layout-view-pages.mjs` and `test-post-layout-view.mjs` replace the
  opt-in checks with: a page with content and no layout shows one box per block in order, there is no
  `[data-use-layout]`, and nothing is patched by opening (Review Focus 1); dragging a box patches a `layoutSpec`; Undo
  after it patches `unset: ['layoutSpec']` (Review Focus 2); a post with no layout shows text, image, text as three
  boxes.
- [ ] **Step 6: Verify:** `node scripts/test-layout-stack.mjs`, `node scripts/test-layout-view-pages.mjs`,
  `node scripts/test-post-layout-view.mjs`, `node scripts/test-goldens.mjs`. Expected: all pass.
- [ ] **Step 7: Commit** `Layout view: a page opens as its media rows; nothing to opt into`.

### Task 4: Shuffle deals what you pick

**Files:**
- Modify: `studio/lib/postDeal.ts` (`held`, `heldBoxes`, `dealCandidates` take the picked boxes)
- Modify: `studio/components/PostLayoutView.tsx` (picking several boxes, Shuffle, Select all, Keep removed)
- Modify: `scripts/test-post-deal.mjs`, `scripts/test-layout-view-pages.mjs`

**Interfaces:**
- Consumes: `dealForPost` and its `fixed` and `pins` inputs, unchanged; `ensureIds`, `bakeView` (`postLayoutOps`).
- Produces:
  - `dealCandidates(layout, body, lattice, measure, baseSeed, opts)` gains `opts.picked?: string[]` (box ids). When
    given, `fixed` is every box of the layout whose id is not in `picked`; `locked` is ignored. Pins pass through as
    today (dealForPost already keeps only pins whose box is held, so a picked box's pin is dropped and an unpicked
    box's pin is kept). Without `picked` the function behaves exactly as today.
  - In the view, `selected: number | null` becomes `picked: number[]` (box indexes), first entry the one the bars act
    on. A click picks one box (as now); shift-click adds or removes a box; a click on empty page clears the picks.
    On a phone (`fingers`) there is no shift: one box at a time.
  - **Shuffle** is the navy button only when something is picked; otherwise it is drawn off (white, ink border) and
    does nothing. It deals with `picked` and saves the result as one Undo step. The picks stay on the same pieces
    after the deal, so Shuffle can be pressed again.
  - **Select all**, right after Shuffle, picks every box.
  - The Keep button goes from the box bar. Boxes saved with `locked: true` still read and draw; Shuffle treats them as
    any other box. Remove stays.

- [ ] **Step 1: Write the failing tests.**
  - In `test-post-deal.mjs`: a dealt layout of a post with 2 texts and 3 images; `dealCandidates` with `picked` = the
    ids of two image boxes: in every candidate, every other box is identical to the original (x, y, w, h, kind, id),
    and the post's items still all have a cell. With `picked` = all ids, the candidates equal those of a call with no
    layout held (same seed). With `picked` omitted, results are unchanged from today.
  - Review Focus 4: a layout with a pin on an unpicked box: the pin survives; a pin on a picked box: it is gone.
  - In `test-layout-view-pages.mjs`: shift-click two boxes, Shuffle: one `layoutSpec` patch, and every unpicked box in
    it is unchanged; with nothing picked Shuffle sends no patch; Select all then Shuffle patches and boxes move; there
    is no `[data-keep]`.
- [ ] **Step 2: Run them, see them fail.**
- [ ] **Step 3: Implement** the `picked` option, then the view changes.
- [ ] **Step 4: Verify:** the two tests above, `node scripts/test-post-layout-view.mjs`, `node scripts/test-goldens.mjs`,
  `node scripts/test-rooms-layout-play.mjs` (Rooms unchanged). Expected: all pass.
- [ ] **Step 5: Commit** `Shuffle deals the boxes you pick; everything else stays`.

### Task 5: The deals float

**Files:**
- Modify: `studio/components/PostLayoutView.tsx`
- Modify: `scripts/test-layout-view-pages.mjs`

**Interfaces:**
- Consumes: `stackLayout` (Task 3); the view's `save` and Undo history.
- Produces: a strip fixed at the bottom left of the Layout pane (`data-deals`): the word Deal, then one thumbnail per
  deal of this session (`data-deal="1"`, `"2"`, ...), each about 60 px wide, the page's boxes drawn as plain fills
  (pictures navy or light gray, text light gray lines; no real pictures, so it stays light). Deal 1 is the page as
  it opened: `stackLayout` if it had no layout, else its saved layout. Each Shuffle adds one. The deal on the page is
  outlined in navy. Clicking a thumbnail saves that deal as the layout, as one Undo step. At most the first and the
  last four are shown. Session only: nothing new is stored, and the strip starts again when the document changes.
  On a phone the strip is not shown.

- [ ] **Step 1: Write the failing test** in `test-layout-view-pages.mjs`: open a page with no layout, the strip shows
  one thumbnail; Shuffle twice (Select all first), three; click 1: one patch, and its `layoutSpec` equals the stacked
  layout's; Undo: back to deal 3's layout (Review Focus 5).
- [ ] **Step 2: Run it, see it fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify:** `node scripts/test-layout-view-pages.mjs`, `node scripts/test-post-layout-view.mjs`.
- [ ] **Step 5: Commit** `Layout view: each deal floats as a thumbnail`.

### Task 6: One tray

**Files:**
- Modify: `studio/components/PostLayoutView.tsx`
- Modify: `scripts/test-layout-view-pages.mjs`, `scripts/test-post-layout-view.mjs` (anything that clicks Lines or
  Zoom)

**Interfaces:**
- Produces:
  - **Grid**: the Lines button renamed Grid (`data-lines` stays so tests keep their handle). The columns
    (`data-columns`, today `zIndex: 4`) and the baseline draw behind the boxes, and the boxes' own fills no longer hide
    them except where a picture is; nothing drawn by Grid takes a pointer event (Review Focus 6).
  - **Zoom out** moves from More into the bar after Grid (`data-zoom-out`, pressed when on). On, the whole page is
    drawn small enough to fit the pane's height. A click on the small page turns it off and scrolls so the spot
    clicked is near the top of the pane. Nothing is written by zooming.
  - More keeps Boxes, Content, Free and the clear button. Undo and Redo stay in the bar.
  - The bar's order: Shuffle, Select all, the grid choice, Grid, Zoom out, Add a box, Undo, Redo, More.

- [ ] **Step 1: Write the failing tests:** the bar's buttons read in the order above; Grid on: `[data-columns]`'s
  stacking order is below the boxes', and a drag on a box with Grid on still moves it; Zoom out on, click near the
  bottom of the small page: zoom is off and the pane is scrolled past its middle; no patch from either.
- [ ] **Step 2: Run them, see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify:** `node scripts/test-layout-view-pages.mjs`, `node scripts/test-post-layout-view.mjs`.
- [ ] **Step 5: Commit** `Layout view: one tray; Grid behind the boxes; Zoom out`.

### Task 7: The Layouts tool joins the Layout view

**Files:**
- Modify: `studio/lib/navTools.ts` (`DROPPED` gains `'layouts'`; the tool stays registered so its address works)
- Modify: `studio/components/PostLayoutView.tsx` (`GRID_CHOICES` plus Chris's own grids)
- Modify: `scripts/test-studio-lib.mjs`, `scripts/test-layout-view-pages.mjs`

**Interfaces:**
- Consumes: `cleanLatticeSpec`, `buildLattice` (`lattices.ts`); the `latticeDef` document (`name`, `spec` as JSON text,
  `studio/schemaTypes/latticeDef.ts`); `parseLayout` already accepts a layout that carries `latticeDef`.
- Produces: the grid choice lists Gerstner, Six, Tufte, then each `latticeDef` by its `name`, read once when the view
  opens (`*[_type == "latticeDef"]{_id, name, spec}`); a grid whose spec does not clean is left out, not an error.
  Choosing one deals on it, and the saved layout carries its `latticeDef` (as layouts from the Layouts tool do).

- [ ] **Step 1: Write the failing tests:** in `test-studio-lib.mjs`, `arrangeTools` drops a tool named `layouts`; in
  `test-layout-view-pages.mjs`, with the stub returning one `latticeDef` named `Wide`, the grid choice shows Gerstner,
  Six, Tufte, Wide, and choosing Wide patches a `layoutSpec` whose `latticeDef.name` is `Wide`; with a broken spec the
  choice shows only the three.
- [ ] **Step 2: Run them, see them fail.**
- [ ] **Step 3: Implement** both changes.
- [ ] **Step 4: Verify:** `node scripts/test-studio-lib.mjs`, `node scripts/test-layout-view-pages.mjs`,
  `cd studio && npm run build`. Expected: pass, build succeeds.
- [ ] **Step 5: Commit** `The Layouts tool leaves the menu; its grids are in the Layout view`.


### Task 8: Check the whole branch and report

**Files:**
- Modify: `docs/superpowers/specs/2026-12-20-page-builder-and-layout-as-one-design.md` (a short Built section)

- [ ] **Step 1: Run every layout test:** `test-goldens`, `test-blocks`, `test-layout-stack`, `test-post-deal`,
  `test-layout-view-pages`, `test-post-layout-view`, `test-studio-lib`, `test-layout-core`, `test-layout-sets`,
  `test-rooms-layout-play`, `test-mosaic`, `test-mosaic-page` (needs `npx astro preview` on port 4321 after a build),
  `test-home-sections` (after a build). Expected: all pass.
- [ ] **Step 2: Check the dealer is untouched:** `git diff origin/main -- src/lib/layout/deal.ts
  src/lib/layout/dealForPost.ts src/lib/layout/lattices.ts src/lib/layout/rng.ts` is empty.
- [ ] **Step 3: Compare the site before and after.** Build `origin/main` as it was before Task 1 and this branch
  (`npx astro build` in two checkouts sharing one `node_modules`), then for every `*.html` under `dist` compare the two
  with every `/_astro/...` file name replaced by one placeholder. Expected: identical, except `style-guide` if a task
  changed what it shows. Any other difference is a fault to fix, not to report as open.
- [ ] **Step 4: Write the Built section** of the design: what each task did, in a line each, and the test output.
- [ ] **Step 5: Commit and push** `Page builder and layout as one: built`.
- [ ] **Step 6: Report once,** in the three piles of the finishing rule. Stop.
