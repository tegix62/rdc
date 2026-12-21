# Pages, part 1: the builder — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A full-screen tool, Pages, in Studio's top bar, where Chris builds a case study, a page or the home page by
clicking pictures, text and blocks onto the page itself, drawn on the grid by his media row rules. Rows only; the site
does not change.

**Architecture:** Storage does not change: a page is its `sections[]`, as the page builder writes it. The tool reads
the document's draft (or published copy), draws the sections as rows on the grid with the site's own sizing
(`src/lib/measure.ts`), and writes every change back to the draft as the page builder would. The editing is pure
functions on `sections[]` in `src/lib/builder/` (tested in Node); the tool (`studio/tools/PagesTool.tsx` and
`studio/tools/pages/`) draws and calls them.

**Spec:** `docs/superpowers/specs/2026-12-21-pages-builder-design.md`. **The look is the mockup:** R4-01 and R4-02, saved as
`docs/superpowers/specs/pages-builder/R4-01.dc.html` and `R4-02.dc.html` (design-canvas files: the markup is plain HTML
with `{{...}}` holes filled by the script at the bottom; read the styles and the script for exact sizes, colours and
behaviour). Chris can show them on the canvas; you cannot open the canvas link. Part 1 builds R4-01's screen without Shuffle, Select all, loose pieces or the deals strip.

**Tech Stack:** Sanity Studio v3 (React, TypeScript, `useClient`), Node test scripts (`scripts/test-*.mjs`, esbuild
bundles), Playwright with a stubbed Sanity for Studio views (as `scripts/test-layout-view-pages.mjs` does).

## Global Constraints

- Read `CLAUDE.md` first. Look rules: Inter Tight and Gothic A1, navy #002885, ink #1a1a1a, white, light grays
  (#f4f4f4, #e6e6e6, #c3cde8), grid blue #8fa5e6, one alert red at most; square corners; no shadows, no transparency,
  no gray text, no dots in copy; buttons at least 40px tall. Use the mockup's sizes and colours, not Sanity UI's
  defaults. On narrow screens use the plain `RoomsTextInput` / `RoomsTextArea` wrappers, never Sanity UI text fields.
- Words: only those in the design's Words section. No new names; if something needs one, ask.
- **The site does not change.** Nothing under `src/` that the site renders changes behaviour (`src/lib/builder/` is
  new and only Studio uses it). Every built page stays identical; the goldens pass unchanged and are never re-recorded.
- Do not change `src/lib/layout/deal.ts`, `dealForPost.ts`, `lattices.ts`, `rng.ts`.
- The tool writes only to drafts (`drafts.<id>`), and only the fields the page builder writes (`sections`, `title`,
  `slug`, `seoDescription`; `layoutSpec` only when Chris clicks to clear it). Publish is the one exception, below.
- Do not merge, deploy or open a PR. Commit on your branch and push it.
- Finish by the finishing rule in `docs/superpowers/specs/2026-12-18-one-layout-across-the-site-design.md`: stop at
  the last task's checks and report once, in its three piles.

## Review Focus

1. Opening a page writes nothing. Only a change writes, and a change writes one patch.
2. Row sizes match the site within 2 px at the same width (Task 2 test against `measure.ts`).
3. A row never holds more than 4 items; a picture moved into a full row lands in a new row below it.
4. Typing never flattens bold, italic or links: paragraphs that carry marks are not typed in place (as the Layout view
   does today).
5. Publish publishes the draft the builder wrote and nothing else.
6. Structure and the Layout view keep working on the same documents.

---

### Task 1: The tool, the top bar and the page list

**Files:** Create `studio/tools/PagesTool.tsx`, `studio/tools/pages/PageList.tsx`. Modify `studio/sanity.config.ts`
(register), `studio/lib/navTools.ts` (`TOOL_ORDER`: `'pages'` right after `'structure'`), `scripts/test-studio-lib.mjs`.

- The tool: `{name: 'pages', title: 'Pages', component: PagesTool}`. Full height under the top bar: the list (240px,
  ink right border) and the page area.
- The list, from one query when the tool opens (and on a change to any listed document): headings Home, Work, Pages
  (Inter Tight 700, 13px, navy) with entries 40px tall: the home page (find how the site loads it and list that
  document), case studies in their order (`orderRank`), pages by title. The open one is navy with white text. The
  open document's id is in the tool's URL so a reload returns to it.
- A narrow screen (`useNarrow` from `studio/tools/rooms/narrow`): the list, and the open page stacked as a phone draws
  it with Move up and Move down. Reuse the Layout view's phone stack (`PhoneStack` in
  `studio/components/PostLayoutView.tsx`): move it to `studio/components/PhoneStack.tsx` and import it in both places.

- [ ] Step 1: failing test in `test-studio-lib.mjs`: `arrangeTools` puts `pages` second, titled Pages.
- [ ] Step 2: implement; `cd studio && npm run build` succeeds.
- [ ] Step 3: commit `Pages: a tool of its own, with the list of pages`.

### Task 2: Rows drawn by the site's rules

**Files:** Create `src/lib/builder/rows.ts`, `scripts/test-builder-rows.mjs`; create `studio/tools/pages/PageCanvas.tsx`.

**Interfaces:**
- `export function pageRows(sections: unknown[], width: number, viewport: {width: number; height: number}): RowBox[]`
  where `RowBox = {key: string; kind: 'pictures' | 'text' | 'block'; type: string; y: number; h: number; edge: boolean;
  panel: 'none' | 'light' | 'dark'; items: {key: string; x: number; w: number; h: number; kind: 'image' | 'video' | 'text'}[]}`.
  Media rows use `rowFill`, `plateRowFill`, `singlePlateFill`, `fullPlateFill` from `src/lib/measure.ts` scaled from
  its `REFERENCE` to `width` and `viewport` (do not copy its numbers). A picture's shape comes from its asset
  reference (`image-<id>-<w>x<h>-<ext>`), a video's from its poster, else 16:9; a text item takes the average shape.
  Text sections: their height from their words at the site's text size. Mosaic: one viewport tall. Gather: as
  `gatherLayout` (`src/lib/gather.ts`) gives. Other blocks: the height the site gives them, or 3:2 of the width when
  there is no rule (say which in a comment).
- The canvas (`PageCanvas.tsx`): gray #f4f4f4, scrolling; the page white, centered, at the width the site's content
  frame has on this screen, never wider than the area less 48px each side. The grid behind everything (z-index 0):
  columns of the chosen grid (Gerstner, Six, Tufte from `LATTICES`, drawn as R4-01 draws them) and the baseline. Real
  pictures in the boxes (`imageSrc` as the Layout view uses it); text in Gothic A1 on an opaque fill so grid lines never
  run through words.

- [ ] Step 1: failing `test-builder-rows.mjs`: at 1512x900 the six rows in `measure.ts`'s comment (single 4:5 and 3:2,
  two-up and three-up of each) come out at its widths within 2 px; a row with a text item gives the text the average
  shape; an Edge to edge row spans the full width; a Mosaic is one viewport tall; heights and tops are whole pixels and
  rows do not overlap.
- [ ] Step 2: implement `rows.ts`; then the canvas drawing a real case study (stub data in the browser test).
- [ ] Step 3: run `test-builder-rows.mjs`, `test-goldens.mjs`, `test-media-row-slots.mjs` if it can run here (it needs
  a built site; say if it could not run).
- [ ] Step 4: commit `Pages: a page drawn as its rows on the grid, at the site's sizes`.

### Task 3: Editing a page's sections (pure)

**Files:** Create `src/lib/builder/edit.ts`, `scripts/test-builder-edit.mjs`.

**Interfaces** (each takes `sections` and returns a new array, never changing its input; new items from `newBlock` in
`src/lib/blocks.ts`):
- `placeRow(sections, at: number, kind: AddId | string)`: a new row or block at index `at`. Image and Video make a
  media row of one; Text a text section; any other block type its empty block.
- `addToRow(sections, rowKey, end: 'start' | 'end')`: an empty picture slot at that end, only if the row has fewer
  than 4 items.
- `removeItem(sections, rowKey, itemKey?)`: an item from a row (a row left empty goes), or the whole row/block.
- `setRow(sections, rowKey, field: 'edgeToEdge' | 'panel', value)`.
- `moveRow(sections, rowKey, to: number)`; `moveItem(sections, fromRow, itemKey, toRow, index)`: into a row with room,
  else into a new row right below `toRow`.
- `setText(sections, rowKey, itemKey | null, paragraphKey, text)`: replaces the words of one paragraph that carries no
  marks; returns `sections` unchanged for one that does.
- `setImage(sections, rowKey, itemKey, assetId)`.

- [ ] Step 1: failing `test-builder-edit.mjs` for each, including Review Focus 3 and 4, and that every result passes
  the schema shape checks `scripts/test-schema-shape.mjs` uses.
- [ ] Step 2: implement. Step 3: commit `Pages: editing a page's sections, tested`.

### Task 4: Clicking things onto the page

**Files:** `studio/tools/pages/PageCanvas.tsx`, `studio/tools/pages/Bar.tsx`, `studio/tools/pages/Chooser.tsx`,
`studio/tools/PagesTool.tsx`; create `scripts/test-pages-tool.mjs` (Playwright, stubbed Sanity, pattern of
`test-layout-view-pages.mjs`).

- **Place here:** hovering empty page space between or below rows shows the dashed outline with Place here; a click
  opens the chooser at that spot: Image and Text as two large buttons, then every other block type the page can hold
  as plain words in the same panel (from `ADD_CHOICES` / `PAGE_BLOCK_TYPES`, labels as the page builder shows them),
  and Cancel. No second level.
- **Add to the row:** strips in the page margin beside rows that have a picture and fewer than 4 items, never on Edge
  to edge rows (as R4-02).
- **Picking:** click a piece: navy outline, and the navy bar above it: for a picture or text in a row, Edge to edge,
  Panel (cycles None, Light, Dark), Remove; for another block, Edit (opens the document in Structure at that block via
  an intent link) and Remove. Click empty space clears the pick.
- **Type in place:** a second click on a picked text paragraph without marks edits it (contentEditable as the Layout
  view does); saved on blur.
- **Pictures:** an empty slot shows Image; clicking it, or Change image on a picked picture, opens a file picker and
  uploads (`client.assets.upload`), or takes a file dropped onto it.
- **Dragging:** a row moves up or down by dragging its pick outline's left strip; a picture drags into another row
  (joins if it has room) or to empty space (a new row there).
- **The tray** (56px, as R4-01): Page settings, Gerstner, Six, Tufte, Grid, Zoom out, then Undo and Publish at the
  right. Zoom out draws the whole page to fit the height; a click zooms back in at that spot. Undo steps back one
  change (the sections before it), and writes that.
- Every change: one patch to the draft (`set` of `sections`, created from the published copy if no draft exists), at
  most one patch in flight; nothing written by opening or looking (Review Focus 1).

- [ ] Step 1: failing `test-pages-tool.mjs`: opening writes nothing; Place here then Image adds a media row patch;
  Text adds a text section; a block word adds that block; Add to the row adds an item; the 5th is refused; Edge to edge
  and Panel patch the row; Remove; typing; dragging a row; Undo restores and writes; Zoom out and back.
- [ ] Step 2: implement until it passes. Step 3: commit `Pages: click things onto the page`.

### Task 5: Page settings, Publish, and pages with a dealt layout

**Files:** `studio/tools/pages/PageSettings.tsx`, `studio/tools/PagesTool.tsx`, `scripts/test-pages-tool.mjs`.

- **Page settings** slides over the right 360px of the page area: Title, Address (the slug, filled from the title until
  Chris edits it, shown as the page's path), Description (`seoDescription`), Close. Writes as the form does.
- **Publish** in the tray: off when there is no draft; on click it publishes the draft the way Structure's Publish
  action does (use Sanity's document actions API or the same transaction it makes; do not hand-roll a different one).
- **A page with a `layoutSpec`:** a line under the tray, "This page has a dealt layout", and a button Use the rows that
  unsets `layoutSpec` (one Undo step). Until then the page draws its rows as usual and editing works.

- [ ] Step 1: failing tests: Address follows Title until edited; Description writes `seoDescription`; Publish sends one
  publish; Use the rows unsets `layoutSpec` and Undo puts it back.
- [ ] Step 2: implement. Step 3: commit `Pages: Page settings, Publish, and the rows instead of a dealt layout`.

### Task 6: Check, compare with the mockup, report

- [ ] Run: `test-goldens`, `test-builder-rows`, `test-builder-edit`, `test-pages-tool`, `test-studio-lib`,
  `test-schema-shape`, `test-layout-view-pages`, `test-post-layout-view`, and `cd studio && npm run build`.
- [ ] `git diff origin/main -- src/lib/layout/deal.ts src/lib/layout/dealForPost.ts src/lib/layout/lattices.ts
  src/lib/layout/rng.ts` is empty.
- [ ] Build `origin/main` and this branch and compare every `*.html` under `dist` with `/_astro/...` names replaced by
  one placeholder: identical (the portfolio page shuffles its tiles per build; compare two builds of main to show it).
- [ ] Take a 1440x900 screenshot of the tool on the stubbed Chateau-like case study and put it beside a screenshot of
  R4-01 (render the saved `R4-01.dc.html` the way the file's script fills it, or ask Chris for a screenshot) in `docs/superpowers/specs/pages-builder/`. Fix any
  difference in type, sizes, colours, grid or tray that is not explained by real pictures.
- [ ] Add a Built section to the design; commit and push `Pages, part 1: built`; report once, in the three piles. Stop.
