# Page builder and layout as one: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the page builder and the layout engine one experience: a page opens in its Layout view, there is
nothing to opt into, both Add menus come from one list of blocks, and the Layouts tool stops being a separate tool.

**Architecture:** Storage does not change: `sections[]` (or a post's `body`) holds content and `layoutSpec` holds
placement, as now. What changes is the way in (Layout first), the starting state (a page with no layout is shown as its
stack, `stackLayout`), and one block list (`src/lib/blocks.ts`) that the page builder, the Layout view and a test all
read.

**Tech Stack:** Astro site, Sanity Studio v3 (React, TypeScript), Node test scripts (`scripts/test-*.mjs`, esbuild
bundles, Playwright with a stubbed Sanity for Studio views).

**Spec:** `docs/superpowers/specs/2026-12-20-page-builder-and-layout-as-one-design.md` (read it, and the two 18 Dec
designs it names, before starting).

## Global Constraints

- Read `CLAUDE.md` first. Its "One layout across the site" rules and its look rules apply: two fonts (Inter Tight,
  Gothic A1), navy, ink, white, light gray plus one alert red, square corners, no transparency, no gray text, no dots
  in copy.
- Chris's words only: the Layout view, the Page tab, Add a box, Text, Image, Video, Mosaic, Gather, Shuffle, Keep,
  Lines, the grids Gerstner, Six, Tufte. No new names; if something needs one, ask.
- `layoutSpec` holds boxes and counts only, never an asset reference (`assertNoAssetRefs`, `src/lib/layout/spec.ts`).
- `node scripts/test-goldens.mjs` passes unchanged after every task.
- A page with no saved layout renders exactly as before on the site (`SectionsOrLayout.astro` is not changed).
- Do not merge, deploy or open a PR. Commit on your branch and push it.
- Follow the finishing rule in `docs/superpowers/specs/2026-12-18-one-layout-across-the-site-design.md` ("How a chat
  finishes"): stop at the last task's checks and report once, in its three piles.

## Review Focus

1. Opening the Layout view must write nothing, now that every page opens on it: one stray patch marks every document
   Chris looks at as changed. (Task 3 test: nothing written by opening.)
2. A block added or removed in the Page tab after a layout was saved: the new block is still drawn, never dropped; a
   removed block leaves no empty box drawn. (Task 3 test.)
3. Undo after the first Shuffle on a stacked page returns to no layout at all (`layoutSpec` unset), not to a saved
   stack. (Task 3 test.)
4. A blog post (body of paragraphs, not sections) with no layout stacks too: each run of text one box, each picture
   one box. (Task 3 test.)
5. Documents that are not pages (Site settings, the contact form, a layout, a room) still open on their form.
   (Task 2 test.)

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

### Task 3: Nothing to opt into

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
  lattice's gap between them; text boxes as tall as `textRows` says at that width, picture boxes 2 high for each 3
  wide (3:2) unless the item gives its dimensions; no pins (the boxes are in reading order, so the page's own flow puts
  each piece in its own box); `seed: 0`, `loose: 0`, `amount: 'some'`, `inventory` counted from the boxes.

- [ ] **Step 1: Write the failing test** `scripts/test-layout-stack.mjs`:
  - a page of a text section, a media row of one image and a Mosaic block (through `sectionsToBody`): 3 boxes, every
    `x === 0` and `w === 58` on `six`, `y` strictly increasing, no two overlapping;
    `postCells(layout, body).rest.length === 0`, and cell `i` holds piece `i`.
  - a post body of two paragraphs, an image, one paragraph: 3 boxes (text, image, text), same checks.
  - an empty body: 0 boxes, and `parsePostLayout(serializeLayout(l))` still parses.
  - every result passes `assertNoAssetRefs`.
  - Review Focus 2: a layout saved for 3 blocks, then a 4th block added to the body: `postCells` puts the 4th in `rest`
    (drawn below, not dropped); a layout saved for 3 blocks with the 2nd removed: no cell is drawn empty.
- [ ] **Step 2: Run it, see it fail** (`stackLayout` missing).
- [ ] **Step 3: Implement `stackLayout`.**
- [ ] **Step 4: Change the Layout view.** With no saved layout the view shows `stackLayout(body, grid)` and writes
  nothing. There is no preview state any more: remove "Use this layout" and "Not on the page yet". Shuffle deals and
  saves at once (`onUse`). The first drag, resize, Keep or Add a box on a stacked page saves `stackLayout` with that
  change applied. Undo of that first save unsets `layoutSpec`. The button that clears a layout stays, under More, with
  its current label.
- [ ] **Step 5: Update the browser tests.** In `test-layout-view-pages.mjs` and `test-post-layout-view.mjs` replace the
  opt-in checks with: a page with content and no layout shows one box per block, there is no `[data-use-layout]`, and
  nothing is patched by opening (Review Focus 1); Shuffle patches a `layoutSpec`; Undo after it patches `unset:
  ['layoutSpec']` (Review Focus 3); dragging a box on a stacked page patches a `layoutSpec`; a post with no layout shows
  text, image, text as three boxes (Review Focus 4).
- [ ] **Step 6: Verify:** `node scripts/test-layout-stack.mjs`, `node scripts/test-layout-view-pages.mjs`,
  `node scripts/test-post-layout-view.mjs`, `node scripts/test-goldens.mjs`. Expected: all pass.
- [ ] **Step 7: Commit** `Layout view: a page starts as it looks, nothing to opt into`.

### Task 4: The Layouts tool joins the Layout view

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

### Task 5: Check the whole branch and report

**Files:**
- Modify: `docs/superpowers/specs/2026-12-20-page-builder-and-layout-as-one-design.md` (a short Built section)

- [ ] **Step 1: Run every layout test:** `test-goldens`, `test-blocks`, `test-layout-stack`, `test-layout-view-pages`,
  `test-post-layout-view`, `test-studio-lib`, `test-layout-core`, `test-layout-sets`, `test-mosaic`,
  `test-mosaic-page` (needs `npx astro preview` on port 4321 after a build), `test-home-sections` (after a build).
  Expected: all pass.
- [ ] **Step 2: Compare the site before and after.** Build `origin/main` as it was before Task 1 and this branch
  (`npx astro build` in two checkouts sharing one `node_modules`), then for every `*.html` under `dist` compare the two
  with every `/_astro/...` file name replaced by one placeholder. Expected: identical, except `style-guide` if a task
  changed what it shows. Any other difference is a fault to fix, not to report as open.
- [ ] **Step 3: Write the Built section** of the design: what each task did, in a line each, and the test output.
- [ ] **Step 4: Commit and push** `Page builder and layout as one: built`.
- [ ] **Step 5: Report once,** in the three piles of the finishing rule. Stop.
