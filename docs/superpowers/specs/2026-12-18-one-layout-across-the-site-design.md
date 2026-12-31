# One layout across the site

Status: written 2026-12-18 from a conversation with Chris; waiting for his approval.
Supersedes, for pages, step 6 of `2026-12-10-one-layout-engine-design.md` (the page-builder Layout block pilot).
Leaves that document's Rooms decisions standing.

## Words

Chris has watched several chats invent their own names for the same things. This document, the plan and the
code comments use his:

- **pictures and text**: what a page is built from, i.e. what goes in a media row today (images, videos, text).
  In code these are still `sections[]` and `mediaRowSection`; that is a code name, not a word for Chris.
- **the layout**: how the engine places a page's pictures and text.
- **the grids**, named so the name says the system:
  - **Gerstner**: Karl Gerstner's Capital grid, 2 to 6 equal columns laid over each other (code id `mobile`).
  - **Six**: six equal columns, the newspaper grid.
  - **Times** (22 Dec): a newspaper front page in twelfths, 1-3-2-2-2-2 (3, 13, 8, 8, 8, 8 units), from the Beaver County
    Times on `layout-references/newspaper-grids-page.jpg`. Code id `times`. Its first reading (4, 12, 8, 8, 8, 8) was shown as
    Rail, then as Tufte from 18 Dec; it stays as `rail`, unchanged, for Rooms and for layouts saved on it, and shows as Times.
  - **Tufte** (22 Dec): one wide column for words and main pictures and a margin for notes and small or upright pictures,
    level with what they explain (38 and 18 units, from the 26 and 12 picas of the Tufte-LaTeX book page). Code id `tufte`.
    A picture takes the wide column or the whole page only if it stays about a screen tall there. Pages and posts only.
  - **Each grid has its own way of arranging a page** (22 Dec, Chris: "make each grid worthwhile"), so it is told apart without
    its lines. Gerstner: many sizes at the tops of squares, with room around them. Six: even lines that fill the page in halves,
    thirds or two thirds and one, and a piece on its own in the middle or right across. Times: a lead on the right with small
    pieces stacked beside it, or right across; in posts the story runs right of a side column. Tufte: a main column and a
    margin. In code: `shufflePage` in `src/lib/builder/shuffle.ts` (`even`, `front`, `main`). Shuffle never gives the page
    already on show (`freshPage`).
  - **How the editor feels** (22 Dec, Chris picked "Steps" from the mockups; `studio/tools/pages/feel.ts`). A dragged piece is
    always at a place on the grid, leans toward the hand, and pops out when pressed. What it lands on goes down to make room, but holds
    until pulled 34px further. Over a row with room it goes with the hand and joins on letting go. No landing outline over
    blocks. Lines are one pixel, a pick 1.5. Words get a pale filled box exactly
    as wide as their column, from the line above the first to the line the last stand on: never a margin (Chris, twice: it makes words
    feel off the grid and out of line with pictures), and no line down the sides, which hugs the letters. Their own lines show inside; they lean by whole lines only. Everything drags from anywhere on it; only a row of several has a bar, beside it. The text lines show only while something moves,
    and typing hides the grid. Moves take 120ms, none under reduced motion. Posts have all of it (23 Dec): a post's box is dragged
    from anywhere, a picture too, so dropping one picture on another moves it there and no longer swaps the two; an older layout is
    first tied (every box keeps what it holds). Phones share it in Computer view.
  - **Words are typed on the page** (Chris: crucial; `TypeWords.tsx`, `src/lib/builder/words.ts`). One click puts the cursor
    there; all the paragraphs of a text are one place to type, with Enter, plain paste, bold and italic; links are kept, and made in the
    form. The page below moves down as it grows. One Undo a sitting. While typing, a text moves from just outside its box. The same
    on blog posts (23 Dec), with their headings and lists: Enter after a heading begins a plain paragraph, Enter on an empty line ends a list.
  - **Room**: the client room's own columns.
  In code these are "lattices"; never say lattice to Chris.
- **Shuffle, Try another, Keep, Arrange by hand**: as in Rooms.
- **Mosaic block**: the Lands look from the portfolio's All view, filling one screen, a block of its own.
- **Edge to edge**: full bleed.

## One set of parts (Chris, 23 Dec)

Chris: one piece of the site gets developed, the others that should work the same fall behind, then one of them is
developed and gets better than the first. He wants pages, case studies, blog posts and Rooms to share one direction: the same
buttons, icons and feel, each keeping the functions only it has. So:

- **What each kind of page has of its own** is how its content is saved, what its pieces are, and functions no other has
  (a room's sending, signing, watermarks and screens). Everything else is one part that all of them use.
- **A better version replaces the shared part**, so every place gets it at once. A second version beside it is the failure.
- **How saved content looks never changes for this.** Nothing is converted.

Where it stands:

| | Pages, case studies | Blog posts | Rooms |
|---|---|---|---|
| Typing on the page, the box round words, Bold, Italic, Link | `TypeWords.tsx`, `words.ts` | the same | the same typing, on the preview (`previewWords.tsx`), without Bold, Italic, Link: the words are stored plain. A question can be reworded on the preview until it is sent (31 Dec) |
| A link in the words: where it goes is typed in the bar, a page here (/about) or a whole address | `WordTools` in `TypeWords.tsx`; stored as `studio/schemaTypes/wordsLink.ts`; what is a link is `src/lib/button.ts` | the same | none: the words are stored plain |
| Dragging: Steps, and what a piece lands on makes room | `feel.ts`, `builder/loose.ts` | the same, through `builder/postMove.ts` | its own (`Preview.tsx`) |
| Buttons, and how a chosen one looks | `studio/tools/button.tsx`, `buttonStyle.ts` (no box; one filled navy; chosen is a navy line under it and bold) | the same | the same |
| Icons, and the grids' pictures | `studio/tools/icons.tsx` | the same | the same |
| The top bar: back and name, Undo, Redo, the tool's own actions | `studio/tools/ToolBar.tsx` | the same | the same, also over the phone's Manage screens |
| The list: groups, a plus, the open one with the line under it, over the work from the back arrow | `studio/tools/DocList.tsx` | the same | the same |
| New: made at once, the rest filled in where it lives | the plus makes the page | the same | the name and the kind, then you are in the room |
| Colours and type | `studio/tools/look.ts` | the same | the same |
| Undo and Redo, their keys and buttons | `studio/tools/undo.ts` | the same | the same, for an open update (`Composer.tsx`); a question, a file and a sketch cannot be brought back and ask first |

How parts look and behave, which to use, and what is still in two versions: `docs/ui-rules.md`. New lines go there.

Order: words on posts (done); dragging on posts (done); then one set of buttons, icons and colours for Pages and Rooms;
then what is alike in how a room is edited. Each Rooms step is Chris's to approve first, with a picture of before and after.

## Why

Each engine grew in one corner of the site: the layout tool on blog posts, a whole presentation system in Rooms,
Lands in the portfolio's All view, and the media row in case studies. Chris wants them to work together as one
central system so he can build any page, the home page included, from pictures and text and lay it out with the
grids, and so that work on one part improves the others instead of drifting.

What prompted it now: next to well-made portfolios (Pentagram case studies, Andrea Trabucco-Campos) the site feels
too busy. He wants a few larger pieces of selected work that lead visitors to case studies, while keeping the busy
Lands field behind them as a compromise.

## Goals

1. Every page built from pictures and text (case studies, pages, the home page, blog posts) can be laid out on a grid
   with the dealer posts already use: Shuffle, Try another, Keep, drag boxes.
2. A Mosaic block that fills one screen with the Lands look and rearranges round a clicked picture. A group of
   pictures in a media row can fill its box as a row (today's) or the Rooms fills (grid,
   cluster, gather, gather with a lead left or right).
3. Edge to edge for any group of pictures.
4. Any picture can link to a case study. Selected work is a 4:5 group whose pictures link to their case studies.
5. The home page is built from pictures and text between its headline band and its closing, with today's Lands
   field kept until Chris adds his own.
6. Everything above the dealer is one shared piece of code for pages and Rooms, so a fix made while building pages
   reaches Rooms too.
7. A rule in `CLAUDE.md` keeps it that way for future chats.

## Non-goals


- Room to case study. Too abstract for now (Chris, 18 Dec). Not designed.
- Merging the two dealers. Rooms keep their own (screen) dealer; pages use the blog's (scrolling) dealer. Chris
  chose this so nothing he has learned or kept in his test room changes.
- New block types. The page builder's add menu does not grow (the Mosaic block replaces the unused Grid block).
- A project card or links on a Mosaic piece. The Mosaic is for looking.
- Other Mosaic styles (later).
- Rebuilding the Rooms editor. Only Lines changes there, to show the grid as well as the baseline.

## Anti-goals (a failure even if it works)

- Menus inside menus. Each new choice is one control where the pictures already are, not a new panel or block.
- Anything live changing by accident. A page with no layout looks exactly as it does today.
- A client room changing. The room goldens must pass unchanged at every step.
- New names. Use the words above.

## Approaches considered

1. **The post Layout view on every page (chosen).** Posts already have a Layout tab in Sanity
   (`studio/components/PostLayoutView.tsx`): deal the post's text and pictures onto a grid, pick one, drag boxes,
   pin. Give case studies, pages and the home page the same tab, fed by their pictures and text. Least new code; the
   scrolling dealer is what a page needs.
2. Bring the Rooms editor to pages. Gets the feel tuned in Rooms, but the Rooms dealer lays out screens, so it would
   need the blog dealer bolted in, and there would be a second editor for pages beside Sanity's. Rejected.
3. Merge the dealers first. One dealer everywhere; changes how the test room lays out and what Keep replays.
   Rejected by Chris (18 Dec): he does not want to unlearn the room.

## Design

### What gets dealt

A page's content is its `sections[]`. The dealer works from counts (head, text, image, video, sketches). The page
is cut into pieces the way `postFlow.ts` cuts a post body:

- A media row becomes **one box for its pictures and videos**, filled by the row's arrangement, plus **one text box
  per text item** it holds. A row of one picture is a picture box, as in a post.
- A text section is a text box.
- Any other block (gather, grid, the rarely used ones) takes a box of its own and draws as it does today inside it.
- A page with no layout saved renders exactly as today, through `Sections.astro`.

The layout is saved on the document as `layoutSpec`, the same box-list format posts use (`src/lib/layout/spec.ts`),
with the same rule: boxes and counts only, never an asset reference.

### Arrangements of a group of pictures

One new choice on the media row, **Arrangement**: Row (default, today's behaviour), Grid, Cluster, Gather,
Gather lead left, Gather lead right. These are the Rooms fills from `src/lib/layout/sets.ts` (`fillSet`), already
shared. Outside a layout (a page with no `layoutSpec`) the arrangement applies across the page's width.

### The Mosaic block (Chris, 18 Dec)

The old Grid block (`gridSection`, built and never used) becomes the **Mosaic block**, so the add menu does not
grow. Its purpose is to show a lot of pictures beautifully, not to lead anywhere: its pictures carry no links.

- It fills one screen, like a single full image in a case study: the window's height on desktop, the phone
  screen's height on a phone. It never runs taller and never scrolls.
- At rest it looks like the Lands mosaic in the All view, packed into that screen: the Lands engine
  (`generateWorld` in `src/lib/world.ts`) on the block's own pictures, each sized from its shape.
- No controls at all: no Shuffle, no plus or minus, for visitors or in Studio. It lays itself out once from its
  pictures; changing the pictures lays it out again.
- Click a picture: it grows and the rest rearrange around it, as the portfolio's brand identity view does, still
  inside the one screen. Click it again or press Escape and it goes back. This is new: Lands packing and gathering
  round an opened piece have not been combined inside a fixed height before. It needs a small script for visitors.
- Pictures come from Sanity's library or a new upload, picked by hand, in the order listed.
- Other mosaic styles are for later, not this project.
- Before converting, check whether any document holds a Grid block; if one does, convert its pictures and drop its
  words tiles only with Chris's say.

### The Layout view: edit the page itself (Chris, 18 Dec)

**The problem it solves.** Today laying out a page takes several steps in separate places. In the Layouts tool you
deal a layout and keep it as a saved layout; on a post you pick it from the Layout menu or use "Make post draft", and
only then are the post's words and pictures counted and put in it; the post's Layout view has its own Deal panel with
steppers for how many pictures and how much text; in Rooms there is the same again with its own buttons and menus. Chris
found Rooms a hassle to edit for this reason, and the post Layout view easier because it was closer to one place.

**What it should be instead.** One screen, the Layout view, which is always the page itself: its real text and pictures,
placed on the grid. You edit the page there and nowhere else. Concretely:

- No separate step to make, save, print or attach a layout. No Deal panel with counts to set, no picker of saved
  layouts, no leaving to another tool and coming back. A layout is part of the page, saved with it.
- Any change, whether to the words, the pictures or the layout, shows at once on that same page.
- It is the standard for editing a layout on a page, a post, and later a room (the name is the existing one: the
  Layout tab Chris already has on posts).

What it does:

- **Blank page:** an empty page on the grid. Click empty space (or a plus) and choose what goes there: text,
  image, video, Mosaic. It appears as a box. Build outward by clicking and dragging boxes on the grid.
- **Page with content:** the content is already there, laid out. The first layout is dealt for you from
  exactly how much text and how many pictures there are (counting content first is what makes the deal good, so it
  stays, but it is automatic, not a step). Shuffle or Try another redeals; Keep holds a box; drag and resize any box.
- **Content and layout are the same thing.** Typing a paragraph or adding a picture is adding a box; there is no
  separate list of content to keep in step with the boxes.
- **Lines shows both grids.** One Lines button, everywhere there is a Layout view (Rooms, posts, pages): it draws the
  baseline lines and the columns of the grid in use (Gerstner, Six, Tufte, Room), so Chris can see what his boxes snap
  to. The Layouts tool's column guides (`guides: s.view.columns`) already draw the columns; Rooms' Lines
  (`.lines` in `Preview.tsx`) draws only the baseline today.
- **Few controls.** Shuffle, Try another, Lines, the grid, and the plus. Anything else is folded away.

Rooms are not rebuilt in this project, but when a Rooms screen is touched it moves toward this: Lines first.

### Edge to edge

A switch on the media row. On a page with no layout it breaks the row out to the window's width (the CSS the
phone shelf already uses: `width: 100vw; margin-inline: calc(50% - 50vw)`). On a page with a layout, a box marked
edge to edge takes the full width of the window on its own band; nothing sits beside it.

### Links to a case study

An optional reference to a case study on each picture in a media row. Clicking the picture goes there. The 4:5 slot
shape already exists.

### The home page

`src/pages/index.astro` keeps the headline band and the closing (`WorkFirst.astro`). Between them it renders the
home page document's `sections[]` (through its layout if it has one). While those are empty, today's Lands field
shows, so the live site does not change until Chris builds the middle.

### Phone

A page stacks in reading order. Each group keeps its phone behaviour from today, including the case study shelf that
scrolls sideways when a row has many pictures. On the home page that shelf is off: rows there stack instead.

### One shared piece above the dealers

These live in `src/lib/layout` and are used by pages and Rooms alike: the grids, the fills, Try another,
Keep, the Mosaic, box dragging (`edit.ts`), block looks, the phone rules. Rooms editing screens stay in the Rooms tool; where a
part of them is not about fitting a screen and pages need it, it moves to shared code instead of being copied.
Only the two dealers differ: `deal.ts` (scrolling, pages and posts) and `compose.ts` (screens, Rooms).

### The CLAUDE.md rule

Added under a new heading, worded as agreed:

- Layout work that is not about fitting a screen goes in the shared layout code (`src/lib/layout`), never only in a
  Rooms or post folder. Shared features are switched on for pages or rooms only when Chris asks.
- Before committing layout work run the goldens (`node scripts/test-goldens.mjs`); both room and layout cases must
  stay identical.
- Use Chris's words (the list above), not new names.

## Order of work

Each step ships alone and leaves the live site unchanged until Chris uses it:

1. CLAUDE.md rule and the words list; Rail shown as Tufte everywhere Chris sees a grid's name (Studio, Rooms).
2. Media row: Arrangement (Row and the Rooms fills), Edge to edge, Links to. The Mosaic block, replacing the Grid block.
3. The home page renders its sections between band and closing, with the fallback.
4. The Layout view as described above (edit the page itself) on case studies, pages and the home page, replacing the post Layout
   view's Deal panel and layout picker, and on posts too so they match. Lines shows baseline and columns.
   **This step is new, not a tweak** (Chris, 18 Dec). The post Layout tab is underdeveloped and Rooms is
   overdeveloped and tangled into its screens; what he wants is neither: a blank-page editor you build on by
   clicking. It takes the post Layout view's easy feel, the Rooms parts that are about editing (the quick plus,
   Trade places, touch dragging, sets), and adds starting blank. It needs its own short design with mockups
   before any plan. Steps 1 to 3 do not depend on it.

## For the chats that build this (read first)

This design is the brief. Chris coaches from the chat that wrote it; each building chat works one piece.

- Read this file, `CLAUDE.md`, and (for anything touching Rooms) the Rooms spec before starting.
- Do your piece, not the next one. Do not add features, settings or menus that are not written here. Chris has seen
  earlier chats over-build; smaller and finished beats larger and half done.
- Use Chris's words (see Words). Do not invent names for things; if something needs a name, ask.
- Do not merge, deploy or open a PR unless Chris asks. Commit on your branch and push it.
- When done, say what is built, what is not, and what you checked, with the evidence (test output, a screenshot).

### How a chat finishes (the finishing rule)

Chats drift and then never feel finished, ending with a list of things left open. So:

- The step's "What done means" is the finish line. When every item on it is true and checked, stop and report. Do not
  keep polishing, and do not start the next step.
- **Nothing is left "open".** Each loose end is one of three things, and the report sorts them that way:
  1. **Done**, with the evidence.
  2. **Not in this step, on purpose**: it is in the design's non-goals or belongs to a later step. One line each.
  3. **Needs Chris**: a decision only he can make. Give the question, your recommended answer, and what you did in
     the meantime (the recommended default, so nothing is blocked).
  Anything else is either in the design, so do it, or not in the design, so leave it out. It is not "open".
- If something is bigger than the design said, stop and say so in a sentence. Do not quietly grow the step.
- Report once, in that shape. Chris's coach checks the report against "What done means" and sends back one list of
  anything missing; fix that list and report again, short.

### What done means, by step

1. **Rule and Tufte.** `CLAUDE.md` holds the rule. Wherever a grid's name shows (Studio layout tools, Rooms), Rail reads
   Tufte; the code id stays `rail`; layouts saved before still open. `node scripts/test-goldens.mjs` passes unchanged.
2. **Media row and Mosaic block.** Arrangement, Edge to edge and Links to exist on the media row; a page that uses none
   of them renders the same HTML as before (compare before and after on a case study). The Mosaic block fills exactly
   one screen on desktop and on a phone, has no controls, grows a clicked picture and rearranges the rest inside the
   screen, and closes on a second click or Escape. The Grid block is converted without losing any page that uses it
   (check the data first; ask Chris if a page uses its words tiles).
3. **Home page.** With no sections on the home page document it looks exactly as today; with sections they show between
   the headline band and the closing.
4. **Layout view.** Needs its own short design round with Chris first, starting from the mockups (open questions
   below). Done means the behaviours listed under The Layout view, on desktop and phone, and goldens unchanged.

### Open for the step 4 chat

Mockups: https://claude.ai/artifact/KPH8PBTia6EPxbveAvPZFc (desktop blank and with content, phone blank and with
content; the content boards are playable). These are for reacting to, not final.

- Controls shown: Shuffle, Lines, the grid choice, Add a box, and per box Keep and Remove. Chris has not confirmed
  this set.
- Starting blank: click anywhere, then choose Text, Image, Video or Mosaic. Not confirmed.
- **Phone.** Chris wants a phone version. Proposed, not confirmed: on a phone the Layout view edits how the page
  stacks (the order, and each block's look through a Looks choice), as Rooms' phone does, with Phone and Desktop as
  two formats of the same view; the grid placement is edited in Desktop. The alternative is the desktop grid page
  scaled down on a phone with tap and drag. The step 4 chat asks Chris this first.
- Whether Try another is needed beside Shuffle on a page that scrolls.

## Left to the builder

- Exact Mosaic columns for a given screen shape, and how the rest move when a picture grows (keep the Lands look).
- Test layout and fixtures, following the existing `scripts/test-*.mjs` pattern.

## Calls made in writing this (not yet confirmed by Chris)

- The Rooms grid fill is offered as "Grid" in Arrangement (no clash now the Grid block is the Mosaic block).
- How big a clicked Mosaic picture grows: about half the screen, adjusted in review.
- Other blocks take a box of their own on a laid-out page rather than being refused.
- Edge to edge on a laid-out page is its own band, nothing beside it.
- On the home page the sideways phone shelf is off.

## Button and Embed, and boxes on the lines (22 Dec)

- **Button** (`buttonSection`: words, link, outlined) and **Embed** (`embed`: a Bandcamp, Spotify, SoundCloud or Apple Music
  code or link) are on the plus, on pages, case studies and posts. Picking one shows what it is made of right under it
  (`studio/tools/pages/BlockFace.tsx`); there is no form to open. The link is read in one place, `src/lib/button.ts`:
  a page here (`/contact`), a full address, a bare address or an email; anything else is refused, and a button with no
  words or no link is not drawn on the site. A YouTube or Vimeo paste into an Embed becomes a Video.
- Both are a line of the words' own column, so they stay under the words they follow; on a page a player is never wider
  than it was made for.
- **Every box of a page's layout runs from column line to column line** (Chris: "some of your boxes also don't completely
  reach their sides onto the grid"), and its picture fills it. `gridSpan` in `src/lib/builder/toLayout.ts` picks the
  columns; Shuffle only uses spaces a piece can fill. A page that was never shuffled is on
  the lines of Six too (decided 22 Dec: "four in the middle, but let me pick six per picture"): a row of pictures takes
  the middle columns (`rowSpan`, `onLines` in `Sections.astro`), and Full width in the picture's bar (`wide`, saved on
  the row) gives it all six. It replaced Snap to grid. Pictures in a row stand as far apart as the columns (`--gutter`), so equal
  ones end on lines inside the row too; four across, and pictures of different shapes side by side, cannot on six
  columns without a crop. Desktop only; panels, Edge to edge and slot rows are as they were.
- A lone picture taller than wide used to take only its ratio's share of its row (a 4:5, 80%). Fixed at the source; no
  published page had one.

## Contact form (22 Dec)

- **Contact form** (`contactFormSection`, nothing to set) is on the plus on pages and case studies, not posts. It is the
  form of /contact (`src/components/ContactForm.astro`); its words are Studio's Contact Form document.
- A page holds it once: the plus stops offering it, and of two the site draws the first (`src/lib/oneContactForm.ts`).
- It takes the words' column, and in a layout it fills its box. Shuffle never puts it in a column narrower than 360px.
- The Pages tool draws its first step with the default labels, not Studio's words.

## About made of blocks (22 Dec)

- Pages opens About as blocks that look like it: the picture, the words beside it, Recent work, two buttons
  (`src/lib/builder/fixedPage.ts`). Opening writes nothing. The first change to a block writes them all and empties
  `body` and `heroImage` in the same patch; `about.astro` draws the old arrangement while `body` has words. So the
  live page changes only when Chris publishes it from Pages.
- Work is a new block (`workSection`): one row of the Homepage picks under a heading that is typed on the page.
- A text section's heading is typed in place (not the page's first section, whose heading opens Page settings).
- A box in a layout keeps its size when its words change (`boxesFor` in `shuffle.ts`).
- The collage under the magnifier has no block; it still shows on About when one is picked.

## The finish line (Chris, 23 Dec)

Chris: "I'm overdeveloping my site, so I want to reach a finish point". Done means he can do these alone, on a computer
and a phone: write and publish a post; change and make case studies; build a page; undo a mistake; send a client a room;
change special pages like Home. Then one merge, and two weeks of fixes only. Everything else is later.

## Home made of blocks (23 Dec)

- Pages opens Home as its own four pieces (`src/lib/homeBlocks.ts`): the headline with his face, the row of case studies,
  the field of work, the closing. They are Home's alone: not in the Add menu, moved but never removed. Any other block
  goes between them. The field stays when blocks are added (before, any block took its place).
- As with About, nothing is written until the first change, which fills them from Site Settings. The site draws Home from
  Site Settings until they are published. Both ways build the same page (checked 23 Dec: only spaces in the code differ).
- Words: one click types. Face and portrait: Change image. The row, and which projects the field begins with: pressed as
  pictures, numbered in the order pressed. No Shuffle and no grids on Home.
- The field in Pages is a picture of itself, the same work in the same order in plain squares; the site fits the pieces
  together when it is built.

## Saving in Pages (23 Dec)

- `studio/tools/pages/saving.ts` holds what is waiting to be saved, for each document. What fails is said in a red line,
  tried again, and never published past. Leaving the page or closing the tab while typing keeps the words.
- A change that ends late (a picture uploading) is written as a function of the document, to the page it was made on.
- A change made somewhere else drops this page's Undo steps, since a step puts back a whole page's blocks.
- A published address stays when the title changes. Page settings holds the main image and category of a case study or
  post: without a main image a case study is on neither the Portfolio nor Home.

## Before every merge that touches Pages: random use

`node scripts/stress-pages.mjs --data docs.json --seeds 1-30` uses the Pages tool at random (clicks, typing, drags, Shuffle,
Undo, failed saves, leaving and coming back) on a copy of the real documents, at a computer's and a phone's size, and checks
after every step that nothing is covered, lost or stuck, and at the end that Undo all the way is the start. `docs.json` holds
the published page, siteSettings, caseStudy and blogPost documents; it is not kept in the repo. A failure names its seed, and
the same seed does the same things again. Nothing reaches Sanity.

A button only counts as pressed when the press began on a button (`useOwnPress.ts`): on a phone, a tap that opens something
under the finger must not also press it. The browser starts no drag of its own on a piece (same file): in Safari
the piece then stayed on the pointer.

`check-publish.mjs` builds the site from used and new pages and holds it against what Pages showed, at a computer's width.
`check-backup.mjs` builds it from the weekly backup. `test-rooms-send.mjs` makes, sends and opens a room as the client.
GitHub runs all of them, and the Pages checks in Safari's engine too.

Known gap: Pages does not know the shape of a video file that has no poster, and draws it wide. The site shows it in its
own shape, so what is published is right and only Pages is off.

## A piece goes where it is put, on pages as on posts (Chris, 23 Dec)

- On a computer every piece of a page or case study is dragged as a post's is: to any place on the lit grid, what it lands on
  makes room. Before, only a piece Shuffle had set loose could be placed; the rest could only change order. Over a row with
  room it joins that row. The bar beside a row moves the row. Home, and Phone view, stay rows.
- `letGo` (`src/lib/builder/loose.ts`) gives every section a box where it is drawn. Those boxes are marked `exact`: their gaps are
  kept whole. Layouts saved before are still drawn with halved gaps, and turn exact when a piece is first dragged. Halved, a piece
  could stand only beside the upper half of a taller one.
- The site must have this code before a page dragged this way is published, or its gaps are drawn at half.
- Typed on the page: a heading in a post (the button, or "# "), and a video's link (under the picked video).
