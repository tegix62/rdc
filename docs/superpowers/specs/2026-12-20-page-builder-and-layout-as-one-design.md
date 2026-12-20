# Page builder and layout as one

Status: rewritten 2026-12-20 after the mockup rounds in the coaching chat (canvas "Layout view: editor mockups",
boards R2-07, R2-10 and R3-01). Replaces the first version of this file from the same day. The plan is
`docs/superpowers/plans/2026-12-20-page-builder-and-layout-as-one.md`.
Builds on `2026-12-18-one-layout-across-the-site-design.md` and `2026-12-18-layout-view-design.md` (read both).

## Why

Chris, 20 Dec: the layout engine "kind of just feels like it's a gimmick on the side right now". He wants to build the
site with one tool, the page builder (above all the media row) and the layout engine combined, so the experience is
one thing, and so whatever he adds next joins in instead of sitting beside it.

The tension he worked through in the mockups: media rows make a quick, pretty, rule-following case study page;
dealing gives spontaneity, small pictures and empty space. His answer, 20 Dec: the media rows are the first deal, and
Shuffle deals only what you pick, so a tidy page is never thrown away to try an idea.

## What makes it feel like a side feature today (on main)

1. A page opens on its form; Layout is a second tab (`studio/structure.ts`).
2. A layout is opt-in: a dealt preview marked "Not on the page yet" with "Use this layout" (`PagePanel` in
   `studio/components/PostLayoutView.tsx`).
3. Shuffle redeals the whole page; only boxes marked Keep stay. Chris, 20 Dec: "potentially too destructive".
4. Two Add menus with different choices (`ADDABLE_BLOCKS` in `studio/lib/blockMenu.ts`; the Layout view's own list).
5. The Layouts tool is its own tool in the Studio menu.
6. A new kind of block must be added by hand in five places, so new things drift out of step.

## Decided (Chris, 20 Dec)

- **The Layout view is how a page opens.** Posts, case studies, pages and the home page open on Layout; the form is
  the second tab, titled Page. Other document types open on their form as now.
- **The media rows are the first deal.** A page with no saved layout shows in the Layout view as it looks on the site:
  its blocks in order, each as wide as the page, each media row drawn as its row of pictures at their real shapes.
  Nothing is written by opening it. The first change saves a layout; Undo takes it back. "Use this layout" and "Not on
  the page yet" go.
- **Shuffle deals what you pick.** Click a box to pick it; shift-click adds more. Shuffle deals the picked boxes again,
  anywhere on the whole page, around everything else, which stays exactly where it is. With nothing picked Shuffle does
  nothing and looks off. **Select all** beside it picks every box, so the whole page can still be dealt. Keep goes from
  the Layout view: what you did not pick is what stays. (Rooms keep their Keep.)
- **The dealer does not change.** `deal.ts` gave the layouts Chris liked on the blog post and has not changed since
  10 Dec. No new rules, no scoring, no pacing. Every Shuffle is the same `deal()` call with the unpicked boxes held
  (its `fixed` input). `node scripts/test-goldens.mjs` holds it.
- **The deals float.** A small strip at the bottom left of the view shows a thumbnail of each deal this session, the
  media rows first as 1. Clicking one makes it the page's layout. It lives while the view is open; nothing new is stored.
- **One tray.** The bar along the top holds everything; no second row of buttons for Zoom.
  - **Grid** (was Lines) draws the baseline and the columns **behind** the boxes, never over the words.
  - **Zoom out** (was Zoom, under More) shows the whole page small. Clicking a spot zooms back in to that spot.
- **One list of blocks** in `src/lib/blocks.ts`, read by the page builder's Add menu and the Layout view's Add a box:
  Text, Image, Video, Mosaic, Gather. The old Layout block is no longer offered; pages that use it still draw.
- **The Layouts tool leaves the Studio menu.** Its address still works. Grids Chris built there (`latticeDef`) appear
  in the grid choice after Gerstner, Six and Tufte.
- **A new block is three things, checked by a test:** an entry in `src/lib/blocks.ts`, its type in the page and case
  study `sections` lists, and a case in `Sections.astro`. The rule goes in `CLAUDE.md`.

## Calls made in writing this (Chris can overrule)

- On a phone, where there is no shift key, Shuffle deals the one selected box; Select all still deals everything.
- Rooms keep the word Lines and their Keep until Chris asks to change them there.
- More keeps Boxes, Content and Free for now. Whether they can leave More altogether is a question for after this.

## Not in this (next, once Chris has used this)

- **Add to the row** (mockup 10): a strip at each side of a picture row that adds a picture to it.
- **Click open space to place**: open cells on the page offering Image or Text.
- Rooms. They keep their own editor.
- New block types, new looks, new settings.

## What done means

- Opening a post, case study, page or the home page shows the Layout view first; other documents open on their form.
- A page with content and no layout shows its blocks as the site does, nothing written. The first change saves a
  layout; Undo removes it again. No "Use this layout" anywhere.
- With two boxes picked, Shuffle moves only those two; every other box is where it was, to the unit. With none picked,
  Shuffle does nothing. Select all then Shuffle deals the whole page. There is no Keep in the Layout view.
- The deals strip shows 1 for the media rows and one thumbnail per Shuffle; clicking one makes it the layout.
- Grid draws behind the boxes; Zoom out is in the bar and a click in it returns to that spot.
- Both Add menus come from `src/lib/blocks.ts`. The Layouts tool is not in the Studio menu.
- `node scripts/test-goldens.mjs` passes unchanged, and every built page is identical to the build before this work
  apart from hashed file names.

## Built (20 Dec, tasks 1 to 8 of the plan)

1. One block list: `src/lib/blocks.ts` (Text, Image, Video, Mosaic, Gather). The page builder's Add menu, the Layout view's Add a box and `newItem` read it; `layoutSection` is retired (still drawn, no longer offered); pages can now hold the Mosaic block. `scripts/test-blocks.mjs` checks list, schema lists and `Sections.astro` together.
2. Pages, projects and posts open on their Layout view; the form is the Page tab. Other documents are unchanged.
3. A page with no saved layout is drawn as its blocks in order (`stackLayout`, `pageBody.ts`); looking writes nothing, the first change saves what is drawn with the change in it, and Undo of that first change unsets `layoutSpec`. "Use this layout", "Not on the page yet" and the automatic first deal are gone.
4. Shuffle deals the picked boxes and holds every other box to the unit (`dealCandidates` takes `picked`); shift-click picks more than one, Select all picks every box, nothing picked means Shuffle does nothing. Keep is gone from the box bar.
5. Each deal of the session floats as a thumbnail (`data-deals`); clicking one saves it as one Undo step. Not stored; not shown on a phone.
6. One tray: Shuffle, Select all, the grids, Grid (was Lines, now behind the boxes), Zoom out (was Zoom, now in the bar, and a click on the small page zooms in there), Add a box, Undo, Redo, More.
7. The Layouts tool leaves the menu (its address still opens); its grids (`latticeDef`) follow Gerstner, Six, Tufte in the Layout view and a layout on one carries its definition.
8. Checks: every layout test listed in the plan passes, including `test-mosaic-page` and `test-home-sections`; goldens unchanged; the dealer files are untouched against `origin/main`; the built site is identical to `origin/main` except `portfolio/index.html`, which differs between two builds of `origin/main` as well (it shuffles its tiles per build).

Rulings made while building:
- Zoom out is for looking: its boxes take no pointer events, so a click on the small page zooms in rather than selecting. The old test that dragged at the fitted size is replaced by the zoom-in checks.
- On opening, a page is drawn at the pane's width (the way it looks on the site); the fit-to-window drawing is now Zoom out.
- Picking a grid on a page with no saved layout changes the drawing only; with a saved layout it deals on that grid as before.
- Mosaic, Gather and other blocks with no height of their own are drawn 3:2 of the width in the first deal.
