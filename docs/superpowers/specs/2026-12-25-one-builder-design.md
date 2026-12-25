# One builder: less code, one place for every page

Status: written 2026-12-25 from a conversation with Chris. **Waiting for his approval. Nothing here is built.**
Once approved it replaces the build direction of `2026-12-16-rooms-ux-overhaul-design.md`, and the "One set of parts" table in
`2026-12-18-one-layout-across-the-site-design.md` for Rooms. Until then both stand.

"(call)" marks a choice made in writing this that Chris has not confirmed.

## Why

Chris: one part of the site gets developed and the others that share its engine fall behind. "If the site was basically just
[the Pages tool], I would be content." Rooms is a side project; a way to make PDFs on the same grids, with the same look, is
enough. He wants less code because the site feels over-engineered.

## Goals

1. Pages is the one place a page, case study, post or client document is made.
2. One canvas and one layout engine under all of them.
3. A client gets a PDF, and has a small private page.
4. Every replaced version is deleted in the same step.

## Not in this

- The Portfolio. Chris likes the grid as it is. Its views, Lands and the magnifier stay untouched.
- Cargo or any other site builder (decided 25 Dec).
- New blocks, new grids, new looks for published pages.
- Faster pages for visitors. Most of what goes was never sent to them.

## A failure even if it works

- Two versions of anything left side by side when a step is called done.
- A published page that looks different afterwards.
- A client's sketch, words or name readable by anyone else.
- The private page growing back into Rooms.

## What the code says today (25 Dec 2026)

- About 63,000 lines run the site, Studio and Rooms, about a quarter of them comments. Rooms alone is about 13,000, plus about
  9,000 lines of its tests.
- `PageCanvas.tsx` (840 lines) draws pages and case studies; `PostCanvas.tsx` (899) draws posts.
- Rooms has its own arranger, renderer and dragging (`src/lib/rooms/deck/`, `Preview.tsx`).
- The old Layouts tool's dealer (`deal.ts`) still runs through `layoutsModel.ts` when a box is added to a post.
- Published `sections` hold only picture rows, text and one achievements block. Drafts were not visible.
- **The Sanity dataset is public**: published documents and every uploaded picture can be read without signing in. A client
  document therefore can never be stored there.

## Approaches

For Rooms:

1. PDF only, sent by email. Least code; loses the client's private address. Recommended first, not chosen.
2. **PDF plus a small private page. Chosen by Chris**: he already has the private page and wants to keep it "in some form".
3. Move Rooms onto the Pages canvas and keep all it does. Keeps the 13,000 lines' worth of features to maintain. Dropped.

For the site: moving to Cargo was considered and dropped, because Chris would mind losing the Portfolio.

## Step 1. Client documents and the private page

### What Chris does

Pages gets a fourth group in its list, **Clients**, after Blog. A client opens to their documents, final files, people and links.

```
CLIENTS                    +
  Hollis Coffee
    Documents              +     Sketches 2          sent 4 Jan
                                 Sketches 1          sent 18 Dec
    Final files            +
    People                 +     Dana   Copy link   Contract signed
    Pay link                     Not paid yet
    Messages                     Dana: 3 and 7, please
```

A document opens on the same canvas as a page: same grids, Shuffle, typing, dragging, Undo.

- It has a **sheet**: Screen (16:9) or Letter (call). The canvas shows where each sheet ends.
- **No piece is ever cut by the end of a sheet.** One that would cross moves whole to the next.
- Blocks are text, image and button only (call): a PDF cannot play a video or hold a form. A video goes in as a button.
- **Save as PDF** opens the browser's own print window (call). Text stays text and links work. No PDF library is added.
- **Send**: Chris picks the saved PDF and presses Send. The two steps are because a browser does not hand back the PDF it saves.
  It also means a PDF made anywhere else can be sent the same way.

### Pictures in a client document

- A picture is added as a **Sketch** or a plain picture. A sketch gets the watermark and disclaimer Rooms uses today, and its
  number, so a client can say "3 and 7". Only the smaller watermarked copy is ever on the canvas or in the PDF.
- Originals go to the private storage Rooms already uses.
- Pictures already on the site can be picked too; they are public already.
- Documents are saved in the rooms database, never in Sanity.

### What the client sees

One plain page at the same address as now, `/for/<company>`, in the site's own look:

1. The newest PDF, first. Earlier ones listed under it.
2. Final files, when there are any.
3. Review and sign, until signed. Pay, once signed and until paid.
4. A message box to Chris, emailed to him and kept under Messages.

### Kept, and gone

| Kept | Gone |
|---|---|
| Personal links, "Email me my link", turning a link off | Pages that turn on screen, and the phone version of them |
| Contract link per person, Mark signed, Pay, Mark paid | Tapping picks, notes on a sketch, Yes and No questions |
| Message box | Stages, timeline, scope, progress, due dates |
| Final files | Kits, templates, setups, block wording |
| Watermark, sketch numbers, private originals | Are.na mood boards (a mood board is pictures on a document) |
| Open as client | Referrals and feedback forms |

### Rooms already in use

- They keep working, unchanged, at the same links. No new room can be made in the old tool once Clients is live.
- **Step 1 is not done until the old Rooms is deleted.** The last open rooms are closed, or their updates are saved as PDFs and
  put on the new page (the old room page already prints one page per sheet). Chris says when.
- Notes, picks and files already stored are kept in the database. No table is dropped.

### On an iPhone

Safari blocks the private sign-in inside sanity.studio, which is why `/rooms-admin/` exists. Clients needs the same: that page
stays, and opens Clients on the shared canvas. It must be the same code, not a phone version.

### For the builder

- The canvas reads and writes through `usePageDoc.ts` and `saving.ts`, which speak only to Sanity. They get one narrow seam (read,
  save, upload a picture, picture address) with two sides: Sanity, and the rooms API. Nothing above the seam knows which it has.
- `cdnSrc` is called directly across the canvas; those calls go through the seam.
- Reuse `access.ts`, `tokens.ts`, `adminAuth.ts`, `notify.ts`, `roomsWatermark.ts` and the upload retry code.
- New tables only; `room_items.kind` has a fixed list of values, so documents get a table of their own.
- PDFs stream only to a signed-in visitor of that room, with the same private headers as today.
- Prove on a real iPhone early: Save as PDF from Safari, sheet breaks and fonts. If its print is poor, stop and tell Chris.

## Step 2. Pages is the only place to edit pages

- Page settings gains the fields filled on live documents that Pages has no place for. The builder checks each against the canvas
  first: for case studies client, logo, year, headline, subtitle, summary, one-line summary, result, credits, services, hero video,
  thumbnail, accent colour, archive mark; for posts excerpt, date, thumbnail; for pages the heading. They are folded under More
  (call), so the first view stays as short as now.
- Pages that open a form today (Blog, Contact, Image license, Privacy policy) open on the canvas or in Page settings.
- Projects are reordered by dragging in Pages' list.
- Structure then holds only Pieces, Sketches, Settings, Contact form and Fonts.
- Fields empty on every document, drafts included, are listed for Chris before any is removed.

## Step 3. One canvas for posts and pages

- The page canvas is the one that stays (call). It learns what only posts have: headings, lists, and words that run on.
- Posts keep being saved the way they are. Nothing is converted. A post keeps its date, category and excerpt.
- `PostCanvas.tsx` is deleted at the end of the step.

## Step 4. Leftovers

- Kept layouts and Lattices: the two lists, their types, and `deal.ts` with what only it uses.
- The four older blocks (video hero, stat callout, aesthetic range, layout block), only after a check that no draft holds one.
- Files nothing uses, and the tests of what is gone.
- The Room grid and the first Times (`rail`), if no saved layout is on them.

## Rules for every step

- One step at a time; each ships alone, and the next waits for Chris.
- Before and after: every published page is built both ways and compared. The page and post goldens stay identical. The room goldens
  go only with the old Rooms.
- Each report says how many lines went and how many came. **Each step must end with less code than it began**, tests aside, or it
  stops and Chris is told why. Step 1 is counted after the old Rooms is deleted.
- Tests are deleted only with the thing they test.
- No merge, deploy or pull request unless Chris asks.

## Left to the builder

The layout of the client's screen in Pages, how the sheet ends are drawn, table and route names, and the order inside a step.
Step 1's two screens (the client in Pages, and the private page) are shown to Chris as pictures before they are built.
