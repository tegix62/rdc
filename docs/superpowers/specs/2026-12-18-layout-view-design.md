# The Layout view (step 4 of one layout across the site)

Status: written 2026-12-18 for Chris to react to. No plan and no code until he approves.
Part of `2026-12-18-one-layout-across-the-site-design.md`; words as in that file.

## What it is

One screen that is always the page itself: its real pictures and text, placed on the grid. You edit the page there.
It is the tab posts already have (Layout), now also on case studies, pages and the home page, and the same on posts.
No Deal panel, no counts to set, no picker of saved layouts, no step to make or attach a layout. The layout is saved
with the page.

## What you see

Top bar: the page's name, then **Shuffle**, **Lines**, the grid (**Gerstner, Six, Tufte**; **Post** on posts) and **Add a box**.
Nothing else. Per box, when selected: **Keep**, **Remove**, **Edit**.
Below the bar: the page on the grid, at the pane's width, with Chris's real words and pictures in it.
Lines draws the baseline and the columns of the grid in use (Rooms gets the same Lines, columns added).
Phone and Desktop are two formats of the same view (below).

## Behaviours

- **Page with content.** The first layout is dealt for you from how much text and how many pictures there are. The
  count is automatic (the media row, text section and other-block pieces of the one-layout design). **Shuffle** deals
  again; a box marked **Keep** stays where it is; drag a box to move it, drag an edge or corner to resize (`edit.ts`,
  snapping as the Layouts tool does).
- **Blank page.** An empty page on the grid. Click empty space, or **Add a box**, and choose **Text, Image, Video or
  Mosaic**. It appears as a box on the free cell nearest the click. Build outward by clicking and dragging.
- **Content and layout are one thing.** A box is a block of the page. Adding a box adds that block to `sections[]`
  (Image and Video: a media row of one; Text: a text section; Mosaic: the Mosaic block). **Remove** removes it, after
  the same confirmation the post view uses. There is no second list to keep in step.
- **Edit.** Opens that block's own editor in a panel beside the page (the media row editor, the text editor, the
  Mosaic's pictures). Typing or adding a picture shows on the page at once. No new editors are written.
- **Saved with the page.** The positions are `layoutSpec`, the box-list format posts use (`src/lib/layout/spec.ts`):
  boxes and counts, never an asset reference. Each box points at its block by key. A page with no `layoutSpec` renders
  exactly as today through `Sections.astro`.

## Phone

The phone follows the mobile rules the page builder already has: blocks stack in reading order, a pair stacks, three
or more become the sideways shelf, and on the home page the shelf is off. Nothing is set for it; the default is
trusted. It is also editable, rarely used: choose **Phone** and the page shows as a phone would, a stack. Tap a block
and **Move up** and **Move down** change its place in the reading order. The grid placement (drag, resize, Shuffle) is
edited in **Desktop**. The reading order is the page's one order, so moving a block on the phone moves it in the
desktop's order of blocks too (as in Rooms).

## Where the code goes

`src/lib/layout`: turning a page's blocks into boxes and back (the post flow already does this for a post body), the
add and remove of a block with its box, and the Lines columns. `studio/components`: one Layout view component that
replaces `PostLayoutView.tsx` and is added to case studies, pages and the home page in `studio/structure.ts`. The
Layouts tool stays as it is. Rooms is not rebuilt; only its Lines changes. The dealers (`deal.ts`, `compose.ts`) are not
touched. Posts saved with a layout before still open.

## What done means (from the one-layout design, made checkable)

1. A blank page: click, choose each of Text, Image, Video, Mosaic, and each appears as a box and as a block in the page.
2. A page with content opens laid out with no step in between; Shuffle, Keep, drag and resize work.
3. Changing words, a picture or the layout shows at once in the same view.
4. Lines shows baseline and columns for each grid, here and in Rooms.
5. Phone: the page stacks as the live site does; Move up and Move down change the order and show on the page.
6. Desktop and phone, on a case study, a page, the home page and a post. `node scripts/test-goldens.mjs` unchanged.
7. A page with no `layoutSpec` renders the same HTML as before (compared before and after).

## Questions for Chris, each with the default I will use

1. **Try another.** On a page that scrolls, is it needed beside Shuffle? Default: dropped. Shuffle redeals, Keep holds.
2. **Looks on the phone.** The mockup's tray had Looks (how a block looks on the phone), as Rooms' phone does. Default:
   not built. The phone has Move up and Move down only, because the default phone rules are trusted.
3. **Typing in the box.** Default: Edit opens the block's editor beside the page. Typing straight into the box on the
   page would need a new text editor and I recommend against it.
4. **Posts.** The Deal panel and the saved-layout picker go from the post view too, so posts match. Default: yes.

## Built (2026-12-18)

The Layout tab is on posts, case studies, pages and the home page, one component (`studio/components/PostLayoutView.tsx`).
Decisions Chris made: Try another is dropped (Shuffle redeals, Keep holds a box); the phone follows the page builder's
mobile rules and offers Move up, Move down and Looks (a media row's Arrangement and Edge to edge, nothing new stored);
words are typed in the box on desktop and phone; the Deal panel and the saved-layout picker are gone from posts.

- The bar: Shuffle, the grid (Gerstner, Six, Tufte), Lines (baseline and columns), Add a box (Text, Image, Video,
  Mosaic), More (Undo, Zoom, Free, the Boxes and Content modes). A selected box offers Keep and Remove.
- A page with content opens on a dealt layout that is shown, not saved, until Use this layout. A blank page opens on an
  empty grid; Add a box saves it.
- Adding a box adds the block and the box together, pinned; Remove takes both; Undo puts both back.
- Typing: a second click on a paragraph of the selected box. Paragraphs carrying bold, italic or links are not typed
  in here (the Page tab keeps them), so nothing is flattened.
- Pictures: an empty picture box and the Mosaic upload in the box; a video box takes its address.
- Rooms: Lines now draws the grid's columns as well as the baseline.
- The pure parts are `src/lib/layout/pageBody.ts`; the site draws a page with a saved layout through
  `SectionsOrLayout.astro`, and a page with none exactly as before.
