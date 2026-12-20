# Page builder and layout as one

Status: written 2026-12-20 from Chris's request in the coaching chat; the plan is
`docs/superpowers/plans/2026-12-20-page-builder-and-layout-as-one.md`.
Builds on `2026-12-18-one-layout-across-the-site-design.md` and `2026-12-18-layout-view-design.md` (read both).

## Why

Chris, 20 Dec: the layout engine "kind of just feels like it's a gimmick on the side right now". He wants to build the
site he wants with one tool: the page builder and the layout tool, everything that was in them, combined so that at
least the experience is one thing, and future-proof, so whatever he adds next joins in instead of sitting beside it.

## What makes it feel like a side feature today (on main, 2ff5a55)

1. A page opens on its form; Layout is a second tab, "never the default" (`studio/structure.ts`).
2. A layout is opt-in: a page with content opens on a dealt preview marked "Not on the page yet" with a
   "Use this layout" button (`PagePanel` in `studio/components/PostLayoutView.tsx`).
3. Two Add menus with different choices: the page builder offers media row, text, Mosaic, Gather and the old Layout
   block (`ADDABLE_BLOCKS`, `studio/lib/blockMenu.ts`); the Layout view offers Text, Image, Video, Mosaic.
4. The Layouts tool is still its own tool in the Studio menu.
5. A new kind of block must be added by hand in five places (schema lists, `ADDABLE_BLOCKS`, `pageBody.newItem`, the
   Layout view's menu, `Sections.astro`), so new things drift out of step.

## Decided

- **The Layout view is how a page opens.** Posts, case studies, pages and the home page open on Layout; the form is
  the second tab, titled Page. Every other document type opens on its form as now. (Chris, 20 Dec: "the experience is
  one thing".)
- **Nothing to opt into.** A page with no saved layout shows in the Layout view as it looks on the site today: its
  blocks stacked, one box each. Nothing is written by opening it. The first change (Shuffle, a drag, a resize, Keep)
  saves a layout; Undo takes it back. "Use this layout" and "Not on the page yet" go.
- **One list of blocks** in `src/lib/blocks.ts`. The page builder's Add menu and the Layout view's Add a box both read
  it, so they offer the same things: Text, Image, Video, Mosaic, Gather in the Layout view, and the same block types in
  the page builder. The old Layout block (`layoutSection`) is no longer offered; pages that use it still draw.
- **The Layouts tool leaves the Studio menu.** Its code stays and its address still works. Any grids Chris built there
  (`latticeDef` documents) appear in the Layout view's grid choice after Gerstner, Six and Tufte.
- **A new block is three things, checked by a test:** an entry in `src/lib/blocks.ts`, its type in the page and case
  study schemas' sections list, and a case in `Sections.astro`. The rule goes in `CLAUDE.md`.

## Approaches considered

1. **One experience over the existing storage (chosen).** Keep `sections[]` for content and `layoutSpec` for placement,
   but make the Layout view the way in, drop the opt-in, and drive both menus from one list. Smallest change; nothing
   saved has to move; live pages stay identical.
2. Store each block's place on the block itself (a placement field on every block type). Truer to "one thing" in the
   data, but touches all twelve block schemas, shows placement fields in the form, and needs a migration. Rejected:
   Chris asked for the experience to be one thing, and this costs much more for no visible difference.
3. Retire the page builder form entirely. Rejected: the form still holds title, slug, SEO and the rarely used blocks.

## Not in this

- Rooms. They keep their own editor (`CLAUDE.md`, one layout section).
- Editing grids. The Layouts tool's grid editor stays where it is, reachable by its address.
- New block types, new looks, new settings.

## What done means

- Opening a post, case study, page or the home page shows the Layout view first; other documents open on their form.
- A page with content and no layout shows its blocks stacked, nothing written; Shuffle or a drag saves a layout; Undo
  removes it again. No "Use this layout" anywhere.
- Both Add menus come from `src/lib/blocks.ts`; the Layout view offers Gather; the Layout block is not offered.
- The Layouts tool is not in the Studio menu; Chris's own grids, if any, are in the grid choice.
- `node scripts/test-goldens.mjs` passes unchanged, and every built page is identical to the build before this work
  apart from hashed file names (the same before-and-after comparison the coach ran on 18 Dec).
