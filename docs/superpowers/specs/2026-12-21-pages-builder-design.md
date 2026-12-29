# Pages: the builder, full screen

Status: written 2026-12-21 from the coaching chat; Chris agreed the direction and the three parts ("go with that").
The look and feel are the mockups R4-01 and R4-02 on the canvas "Layout view: editor mockups"
(round four), saved in `docs/superpowers/specs/pages-builder/`. Part 1's plan:
`docs/superpowers/plans/2026-12-21-pages-builder-part-1.md`.

## Why

Chris, 21 Dec: the code should build the template once; then the template builds the rest of the site, by him, not
by chats. The Layout view shipped on 20 Dec is a tab inside a document inside Structure, with small buttons. That is
not it. He wants one full-screen place where the page is the canvas: a grid, and he clicks things onto it, with his
media row rules doing the tidy work.

## The rule (Chris agreed 21 Dec)

**Full bleed breaks the page, rows are tidy, Shuffle deals loose, and the grid sits behind all of it.**

- A page is rows down the grid. A row follows the media row rules already on the site: its pictures share one height,
  widths follow their shapes, at most 4 items, a text item takes the average shape, a lone picture is capped by the
  plate height, a Panel (None, Light, Dark) may sit behind it, Edge to edge breaks it out to the window.
- An Edge to edge row is a break across the page. Between breaks is a stretch.
- Part 2 adds loose pieces: Shuffle takes the pieces you pick out of their rows and deals them loose on the grid,
  anywhere in the stretches, beside narrow rows too, never across a break. Drag a loose piece onto a row with room
  and it joins the row. The dealer (`src/lib/layout/deal.ts`) is not changed.

## The three parts

1. **The builder.** A tool of its own in Studio's top bar, **Pages**, full screen: the list of pages on the left, the
   page on the grid on the right, one tray on top, Page settings for title, address and search description. Click
   empty space to place Image, Text or any block the site already has; Add to the row; pick a piece for Edge to edge,
   Panel, Remove; type in place; drop in a picture; drag rows up and down and pictures between rows; Undo; Zoom out;
   Publish. **Rows only. The site does not change.**
2. **Loose pieces.** Shuffle, Select all, loose pieces on the grid, the deals strip, and the site learns to draw
   pieces beside rows. A page with no loose pieces draws exactly as before.
3. **More to place.** Video's settings in the bar (Playback, Poster background, Mute), then Embed, Instagram, Button,
   Contact form, only those Chris asks for.

## Words

Chris's words only: Pages, Page settings, Title, Address, Description, Publish, Image, Text, Video, Mosaic, Gather,
Place here, Add to the row, Edge to edge, Panel, None, Light, Dark, Remove, Change image, Grid, Gerstner, Six, Tufte,
Zoom out, Undo, Shuffle, Select all, Deal. The block names in the chooser are the ones the page builder uses today.
Never lattice, Rail, stretch or break on screen (stretch and break are words for this document only).

## Calls made in writing this (Chris can overrule)

- **Which documents.** Part 1 opens case studies, pages and the home page. Blog posts stay in Structure until part 2,
  because a post is running text with pictures, not rows.
- **Pages with a dealt layout.** A page that already has a `layoutSpec` from the Layout view opens with a line saying
  so and a button that clears it (with Undo); the site then draws its rows again. Nothing is cleared without that click.
- **Other blocks.** Stat callout, Achievements, the icon tray, Video hero, Mosaic and Gather are placed, moved and
  removed in the builder; picking one offers Edit, which opens that document in Structure at that block (one click,
  Sanity's own form). Moving their settings into the bar is part 3.
- **Publish.** The builder edits the draft, as Structure does. Publish in the tray publishes it. Structure keeps
  working on the same documents.
- **Phone.** Part 1 is for the computer. On a narrow screen the tool shows the page list and the page stacked as a
  phone draws it, with Move up and Move down, the way the Layout view's phone format works today.
- **The Layout view** stays in Structure until part 2 lands, then goes.

## What done means for part 1

- Pages is in the top bar after Structure. Opening it shows the list and, on a click, the page full screen with the
  grid behind it, looking like R4-01 (side-by-side screenshot in the report).
- Every placing, editing and moving action above works on a real case study and on a blank page, and each is one
  Undo step.
- A row drawn in the builder has the widths and heights the site gives it at the same width, within 2 px (the
  numbers in `src/lib/measure.ts`, which `scripts/test-media-row-slots.mjs` already ties to the site).
- Publish publishes; Structure shows the same content.
- Every built page of the site is identical to the build before part 1, apart from hashed file names. The goldens
  pass unchanged.

## Decided after part 1 (Chris, 21 Dec)

- **The grid drawn is the real grid.** Six, Gerstner and Tufte are drawn from `src/lib/layout/lattices.ts` with their
  gutters, over the imagery measure, and the baseline is the site's text baseline. Part 1 drew the mockup's stand-in
  (twelve equal columns, an 8px baseline); a follow-up fixes it.
- **Rows are centered, as the site does today.** Snapping is optional: a row may be set to snap to the grid (its
  edges on column lines, the gaps between its pictures in gutters, the media row rules still deciding its height).
  Off by default, so no live page moves. Part 2 builds it.
- **Full bleed stays as it is** (Chris, 21 Dec): Edge to edge keeps the plate-height cap, so a 3:2 is about two thirds
  of the screen wide. An Edge to edge row is still a break: nothing is ever placed beside it or across it.
- **The grid** was fixed on 21 Dec (`claude/pages-real-grids`, merged): Six, Gerstner and Tufte from `lattices.ts` with
  gutters, the 24px text baseline.

## Built (part 1, 21 Dec)

Pages is in the top bar after Structure: `studio/tools/PagesTool.tsx` and `studio/tools/pages/` (list, tray, canvas, chooser,
Page settings). Storage is unchanged: the tool reads the draft (else the published copy) and writes one patch per change
to the draft. The editing is `src/lib/builder/edit.ts`, the sizes `src/lib/builder/rows.ts` (the site's arithmetic from
`src/lib/measure.ts` at the canvas width; `measure.ts` gained exports only).

Built: the list (Home, Work in Structure's order, Pages by title; the open id is in the address); the page on the grid
(Gerstner, Six, Tufte, Grid, Zoom out); Place here and the chooser (Image, Text, then Video, Mosaic, Gather, Stat callout,
Achievements, Icon tray, Video hero); Add to the row (never past 4, never on Edge to edge); picking with the bar (Edge to
edge, Panel, Remove; Edit and Remove for other blocks, Edit opens Structure at that block); typing in place (paragraphs
without marks only); Image and Change image by file picker or drop; dragging a row by its left strip and a picture into a
row, a full row (new row below it) or empty space; Undo; Page settings; Publish; the dealt-layout line with Use the rows;
the phone list and stack. Checks: `scripts/test-builder-rows.mjs`, `test-builder-edit.mjs`, `test-pages-tool.mjs`.
`scripts/screenshot-pages-tool.mjs` (removed 28 Dec, in git history) wrote `tool-1440x900.png`, `r4-01-1440x900.png` and `side-by-side.png` here.

Where the tool differs from R4-01, on purpose: Shuffle, Select all, loose pieces and the deals strip are part 2; the page
is as wide as the canvas allows (R4-01's is a fixed 1040); heading and text are the site's own text section (R4-01 draws a
64px heading and two text columns); an Edge to edge picture is as wide as the site makes it, which is capped by the
plate height (R4-01 always runs it the whole width).

## Part 2: how it is stored and drawn (written 21 Dec)

Nothing new is stored and the site's layout drawing is reused:

- **A page with only rows has no `layoutSpec`** and is drawn by `Sections.astro` exactly as today.
- **The first Shuffle saves a `layoutSpec`**, the box-list the Layout view already saves and the site already draws
  (`SectionsOrLayout.astro`, `LayoutPost`). Each row is a box as wide as the columns it takes (its centred width, or
  its snapped columns) and as tall as its row; an Edge to edge row is a box the full width. The dealer (`deal`, through
  `dealForPost` with `fixed`) deals the picked pieces around every other box, unchanged.
- **Picking a picture out of a row** splits it: the picture becomes a media row of one (its own section, right after
  its old row), and that is what is dealt. The old row re-balances by the media row rules.
- **Joining a row** puts the picture back into that row's section and removes its box.
- **Use the rows** (part 1) clears `layoutSpec`, so every loose piece goes back to being a row in reading order.
- **The phone** already stacks a layout page in reading order; loose pieces follow the section order.

## Built (part 2, 21 Dec)

Shuffle, Select all, loose pieces, the deals strip and Snap to grid, in `studio/tools/pages/` and `src/lib/builder/`
(`toLayout.ts` rows as boxes, `shuffle.ts`, `loose.ts`, `place.ts`, `deals.ts`). Checks: `scripts/test-builder-layout.mjs`,
`test-pages-tool.mjs`. Screenshots: `scripts/screenshot-pages-part2.mjs` (removed 28 Dec; tool beside R4-02), and the built page with a
Shuffle layout at 1512x900 and 390x844 (`built-loose-*.png`).

- **Stored as designed.** A page of rows keeps no `layoutSpec`; the first Shuffle writes one box per section (`from: 'pages'`
  on each box, pinned to its section key; rows `r1..`, loose pieces `l1..`). `Box.from` is new in `types.ts` and checked in
  `spec.ts`; the dealer files are untouched.
- **The site.** `SectionsOrLayout` passes a Pages layout the sections whole (not split into words and pictures);
  `LayoutPost` marks its cells, stacks them in section order on a phone; `03-blog.css` (end of file) gives those cells the
  imagery measure as their room. Every other page builds to identical HTML (two builds of main and this branch differ only
  in `/portfolio/`, which shuffles per build).
- **Boxes are as tall as their piece drawn inside them**, so the tool and the site agree; a loose box is pushed down clear
  of anything it would overlap.
- **Snap to grid** sets `snap: true` (hidden field on the media row). On a rows-only page it is drawn in the tool only.
- **Not done:** shift-click on a phone (the phone has no canvas); Place here between rows on a page with loose pieces
  (only the end of the page takes a new row).

## Built (part 2b, 21 Dec)

Blog posts open in Pages and the Layout view is gone. A Blog group in the list (newest first, drafts included). A post is drawn
on the canvas by `studio/tools/pages/PostCanvas.tsx` (the drawing moved out of `components/PostLayoutView.tsx`, which no longer
exists): no layout, the post as one running column (`stackLayout`); with one, its boxes as the site places them (`postCells`).
Deal deals the whole post (three deals in the strip, the first on the page), Shuffle deals only the picked boxes, Select all, the
grids (a new grid deals again when a layout is on the page), Undo takes back a deal or an edit in one step. Click or shift-click to
pick; drag a box to move it (pushed down clear of any box it would cover), drag an edge or corner to resize it (refused if it
would cover another), drag from inside a picture onto another to swap them, Remove takes the box away (its words or picture flow
on), Change image, Edit (opens the post's form in Structure at that paragraph; Page settings has Edit too). Every change is one patch
to `layoutSpec` (or `mainImage`/`body` for Change image). On a phone a post is the stack (`PhoneStack`). Structure opens posts,
case studies and pages on their form only; "Open layout" on a post's form opens it in Pages. Dealing is `dealCandidates`; the dealer
files are unchanged. Checks: `test-pages-tool.mjs` (posts block), `test-post-layout-view.mjs` (the drawing, kept checks).
Not carried over from the Layout view: typing in a box, Redo, adding a box, a video box's address, empty boxes asking for content,
Looks, Free, the Boxes and Content modes, the grids from the old Layouts tool, the Layout view on case studies and pages
(`test-layout-view-pages.mjs` went with it; Pages has its own checks).

## Built (part 3b, 21 Dec)

Fewer words, same tool (plan `docs/superpowers/plans/2026-12-21-pages-builder-part-3b.md`). A plus opens Image and Text
with the other blocks as words under them, closed by a click elsewhere or Escape, and Text starts typing. Delete or Backspace removes what is picked; double
click types. The bar lost Select all (Shuffle with nothing picked shuffles everything), Grid (the lit grid again hides
the lines) and Page settings (click the page's heading, or the open page's name in the list). The two banners went: the
deals strip's first thumbnail is the tidy rows.

- Shuffle now works on a page with a dealt layout too (it replaces that layout; Undo brings it back).

## Built (part 4, 22 Dec): the phone

A narrow screen gets the builder, not a stack: `studio/tools/pages/PhoneChrome.tsx` (the bar at the top: Pages, the page's name,
Computer / Phone, and Zoom in with Computer; the row of tools at the bottom), `PageCanvas` and `PostCanvas` with a `phone` prop.
`PhoneStack` and its Move up / Move down are gone.

- **Phone** draws the page by the site's own phone rules (`src/lib/builder/phoneRows.ts`, numbers read off the built site at
  390x844 and checked in `scripts/test-builder-phone.mjs`): a 358 column, 24 between sections, a pair stacks, three or more are a
  strip that scrolls sideways. **Computer** draws the computer page at the phone's width (Zoom in: full size, scrolled sideways).
  Switching writes nothing.
- **Touch.** A tap picks, a second tap adds, a tap on a picked piece drops it, an empty tap drops all. Only a picked piece takes
  the finger; any other lets the page scroll. Two taps on words type; the typed line is kept above the keyboard
  (`useKeepTyping.ts`, from the visual viewport). The pluses are drawn at finger size (between rows, beside a row with room, at
  the end); a plus opens the same chooser. A pick's actions replace the tools in the bottom row.
- **Dragging on Phone** moves the section in page order (a row up or down, or a picture into a row); the computer page follows,
  because it is the same list of sections.
- **Posts on a phone:** Phone stacks the post's boxes in reading order (tap picks, two taps type, Edit, Change image, video
  settings and Remove in the row). A picked piece drags to any place between two pieces or two paragraphs; it moves in the post
  itself (`src/lib/layout/postOrder.ts`) and the layout is made again for the new order, the other boxes keeping their columns.
  A plus sits between every two pieces. Computer is the post at the phone's width: a picked box drags, and its two sides change
  how wide it is. Shuffle, a grid and a thumbnail turn a post to Computer, where the change shows. On a layout made before
  posts were in reading order there are no pluses between, and a drag puts the whole post in reading order, as Shuffle does.
- **Not matched:** the keyboard
  handling is written from the visual viewport and not tried on a real phone.

## Built (a new page, and pictures already uploaded, 22 Dec)

Plan: `docs/superpowers/plans/2026-12-22-pages-new-page-and-pictures.md`.

- **Any page at its address.** `src/pages/[slug].astro` draws a published `page` document whose address no file holds,
  as `/video` is drawn. The taken addresses are `src/lib/pageAddresses.ts` (top level of `src/pages`, `public`,
  `functions`, the sources in `_redirects`, `home`, `ms-paint`); `scripts/test-page-addresses.mjs` checks the list and
  builds the site with made-up documents. New pages are in the sitemap.
- **A plus beside Work, Pages and Blog** (`pages/newPage.ts`): a page held in the tool, written by its first change,
  Page settings open with the cursor in Title. A case study goes last in Work; a post gets today's date.
- **Publish** looks off with no title or address, or a taken one; pressing it opens Page settings with that box
  outlined in red. A published page keeps its own address (About is at `/about`).
- **Home, blog, contact, image licence and privacy** open their form in Structure; ms-paint is not listed.
- **Pictures** (`pages/Pictures.tsx`): wherever a picture is asked for, the uploaded ones, never a Sketch's. An empty
  picture, or a new Image, shows them at once. A post with no layout now takes Image and Text at its end, so a new post
  can be written; the box Place here makes on a post now takes a picture.
- **Not tried on a real phone:** whether the keyboard comes up by itself when a new page opens with the cursor in Title.
- **Not done:** an uploaded picture that no document uses (71 on 22 Dec, a few of them process sketches by their file
  names) is offered; only pictures a Sketch uses are left out.

## Posts in reading order (2026-12-22)

Chris tried Gerstner and Six on a real post: text out of order, two texts side by side, rows of pictures in ribbons.
The dealer counts pieces and scatters boxes, so posts no longer use it. `src/lib/layout/readingLayout.ts` replaces it:

- The words run down the page in one column, 26 to 34 of 58 units wide (the site ends a line at 62 characters). Two texts are never side by side.
- A picture sits beside the words before it (on the right) or after it (on the left), or on its own line between them,
  at its own shape. So left to right and top to bottom is always the order it was written in, on a phone too.
- What a piece is decides where it may go (`natureOf`): a slim player is a line of the words' own column, a wide picture,
  video or row gets a line at least as wide as the words, an upright picture goes beside them, a small file is never
  blown up, and the words' column leaves room for what goes beside it.
- Shuffle changes where the words sit, how wide they are, and where each picture goes. With boxes picked, only those.
- Gerstner, Six and Tufte keep the arrangement and move each box to that grid's nearest columns.
- No Deal button on posts. Blank paragraphs are not drawn (the site shows nothing for them), an embed shows its player,
  an empty row shows a plus.
- Every paragraph is pinned to its box and every box is `from: 'post'`, so layouts saved before this draw as they did.

Checks: `scripts/test-reading-layout.mjs`. `postDeal.ts`, `dealDefaults.ts` and `dealForPost.ts` are now used only by
their own tests.

## Typing has what the form had (2026-12-28)

Chris: typing body text on the page should have the writing features of the form. Built into the same typing and bar
(`pages/TypeWords.tsx`, `src/lib/builder/words.ts`), everywhere body text is typed: posts, Text blocks, a case study's
summary and credits. Single lines (headlines, Rooms' and the site's words) are as before.

- Two headings (h2, h3), bulleted and numbered lists, quotes. `# `, `## `, `- `, `1. ` at the start of a line. Enter in
  an empty line of a list or a quote ends it.
- A paste keeps bold, italic, links, headings, lists and quotes. It is read into paragraphs and written from those; the
  pasted HTML never goes in. Links only to http, https, mailto or a path on the site. All else comes in as words.
- Underline, strike and code are not offered; text that has them keeps them (typing used to drop them).
- The summary and credits schemas now take these styles and lists. Before, they were bold, italic and a link only.
- The site draws h2 and h3 alike (both `--t-base`, the two-size scale). Not changed.
- On a phone the bar takes two rows.

Checks: `scripts/test-pages-words.mjs` (the data and the paste), `scripts/test-pages-typing.mjs` (in a browser).
**Not tried on a real phone**, or with a paste copied from Google Docs or Word themselves.
