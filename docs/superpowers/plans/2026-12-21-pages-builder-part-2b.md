# Pages, part 2b: blog posts in Pages, and the Layout view goes

Spec: `docs/superpowers/specs/2026-12-21-pages-builder-design.md` (Pages; parts 1 and 2 are built and on main).
Look: R4-01 and R4-02 (`docs/superpowers/specs/pages-builder/`). Same tool, same bar, same tray. Nothing new on screen
that a case study does not already have, except where this plan says so.

## Why

A blog post is the one kind of page Pages cannot open. Posts are still laid out in the Layout view, a tab inside the
post in Structure, which is the tab-in-a-tab Chris rejected. Once posts open in Pages, the Layout view has no job left
and goes.

## What a post is (do not change this)

- A post's words and pictures are `body` (portable text, with `image`, `mediaRowSection`, `embed`, `gridSection`,
  `boxBreak` in it), not `sections`.
- A post with no `layoutSpec` is drawn by the site as one running column. A post with one is dealt: `postCells`
  (`src/lib/layout/postFlow.ts`) puts its words and pictures into the boxes. That is the whole-post Deal Chris liked
  ("the original layouts that I saw when I first made it were fire after a few prompts").
- Dealing is `dealCandidates` (`studio/lib/postDeal.ts`), with `picked` for dealing only some pieces again. Box edits are
  `studio/lib/postLayoutOps.ts` and `src/lib/layout/edit.ts`. Reuse them; do not write new dealing.
- The dealer does not change: `deal.ts`, `dealForPost.ts`, `lattices.ts`, `rng.ts`. Goldens are never re-recorded.

## Rules for the build chat

- Chris's words only on screen: Pages, Page settings, Publish, Grid, Gerstner, Six, Tufte, Zoom out, Undo, Shuffle,
  Select all, Deal, Remove, Change image, Edit. The list heading is Blog. Never lattice, Rail, unit, candidate or pin.
- Look rules from CLAUDE.md: Inter Tight and Gothic A1, navy/ink/white/light gray plus one red, square corners,
  no transparency, no gray text.
- Layout work goes in `src/lib/layout` or `src/lib/builder`, not in a Studio-only copy.
- Do not merge, deploy or open a pull request.

## Tasks

### 1. Posts in the list, opened on the canvas

- `PageList.tsx`: a Blog group under Pages, newest `publishedAt` first, drafts included (as the list does now).
- A post opens on the same canvas as a case study, at the same width and with the same grid behind it.
  - No `layoutSpec`: the post as one running column, as the site draws it, with its title and header picture.
  - With one: the boxes as the site places them (`postCells`), drawn the way `PostLayoutView.tsx` draws them today.
    Move that drawing into `studio/tools/pages/` (one file, `PostCanvas.tsx`); do not copy it.
- Page settings for a post: Title, Address, Description, as for a page. Everything else about a post (category,
  date, excerpt, narration) stays in Structure; Edit in Page settings opens the post's form there.
- Picking text offers Edit, which opens the post's form in Structure at that paragraph. Words are not typed in Pages
  in this part.
- Done-check: screenshots at 1440x900, not Zoom out, of Pages on a post with no layout and on the post that has one
  ("Untitled post", the only document with a `layoutSpec` today), each beside the same post on the built site.

### 2. Deal, the deals strip, Grid

- Deal (in the bar where Shuffle is on a case study) deals the whole post: three deals in the deals strip, as part 2's
  strip shows Shuffles. Clicking one puts it on the page and saves `layoutSpec` to the draft in one patch.
- Gerstner, Six, Tufte pick the grid; with a layout on the page, changing the grid deals again on that grid.
- Undo takes back the last deal or grid change in one step.
- The line under the bar on a dealt post: "This post has a layout", with a button that clears `layoutSpec` (with Undo).
  The button's word is Chris's call; until he names it, use "Clear the layout" and list it in the report.
- Done-check: a test that Deal writes one patch holding only `layoutSpec`, that the saved layout reads back
  (`parseLayout`) and holds no asset references (`assertNoAssetRefs`), and that Undo restores the earlier value.

### 3. Pick and Shuffle

- Click a picture or a text box to pick it; shift-click picks more; Select all picks every piece.
- Shuffle deals only the picked pieces again, the rest held (`dealCandidates` with `picked`), into the deals strip.
- Done-check: across 10 seeds, every unpicked box is unchanged and nothing overlaps.

### 4. Moving things by hand

- Drag a box to move it, drag an edge or corner to resize it, snapped to the grid as the Layout view does now
  (`edit.ts`). One patch on drop.
- A picture dropped on another picture swaps the two (the Layout view's Content mode, without a mode switch: dragging
  from inside a picture moves the picture, dragging the box's edge moves the box).
- Remove on a picked box removes the box; its words or picture flow on to the next boxes, as the site does.
- Done-check: drag, resize and swap tests in `test-pages-tool.mjs`, each one patch, nothing overlapping after.

### 5. The phone

- On a narrow screen a post shows as the phone draws it (`PhoneStack`), as the Layout view's phone format does today.

### 6. The Layout view goes

- `studio/structure.ts`: posts, case studies and pages open on their form only. No Layout tab.
- Remove `studio/components/PostLayoutView.tsx` once nothing imports it. Keep `postDeal.ts`, `postLayoutOps.ts`,
  `PhoneStack` and anything Pages now uses.
- `scripts/test-post-layout-view.mjs` and `test-layout-view-pages.mjs`: keep every check that is about the shared code
  (dealing, pins, the stack); move the ones about the view to `test-pages-tool.mjs`; drop only checks for things that
  no longer exist, and list them in the report.
- Update the spec's "Built" section and the line in CLAUDE.md that points at the Layout view, if any.
- Done-check: `npx sanity build` in `studio/` succeeds; `grep -r PostLayoutView studio src` finds nothing.

## Done for the whole part (send all of it)

1. `node scripts/test-goldens.mjs` and every `scripts/test-*.mjs` touched pass; `git diff main --stat` shows no change
   to `deal.ts`, `dealForPost.ts`, `lattices.ts`, `rng.ts`.
2. `npm run build` on main and on the branch; every HTML file compared with `/_astro/` hashes ignored. Only
   `portfolio/index.html` may differ.
3. The screenshots from task 1, plus one after a Deal and one after a Shuffle of two picked pieces, at normal zoom.
4. A list of anything not done, and any word you had to put on screen that is not in the list above.
