# UI rules

Read this before changing anything a person sees or presses in the Studio (Pages, Rooms, Pieces, Site) or in a client's room.
Every shared part, in every state, is drawn from the live code at `/parts/` (`public/parts/`, built by `scripts/build-parts.mjs`).
This page is the one copy of these rules. Specs say what a feature does; where one disagrees with this page about look or
behavior, this page wins. Chris changes the rules; a session writes the change here in the same commit.

## What it is for

One simple building experience, like Cargo, as good on a phone as on a computer. Minimal but sophisticated. No part of the
site gets a better version of a thing while the others keep the old one.

## How things behave

1. **If a thing shows what it does, it has no word, heading or explanation.** Icons and pictures first. Every button still
   has a name for a screen reader and as a tooltip. A choice nobody could guess from its picture keeps its word.
2. **Undo is the safety net.** Everything can be undone and redone, so there is no "are you sure?". Only what cannot be
   brought back asks first (a file, a question, a sketch, a sent update), with a second press on the same button.
   A list has steps of its own: a page deleted or moved comes back with the same two arrows while the list is on the screen.
3. **Settings are on the piece.** Pick it and its buttons are there. Page settings holds only what the page does not show.
4. **Words are typed where they stand.** One press puts the cursor in. No form, no box that opens somewhere else.
5. **A plus brings up a menu.** An empty place shows a dashed spot with the icon of what goes in it. Visitors never see one.
6. **One change, one save, one Undo step.** It saves by itself. Looking at something never writes anything.
7. **Layouts take the content into account.** Nothing is sliced, boxes reach their lines, everything stands on one shared
   left edge.
8. **What is drawn while editing is what the site draws.** If the site shows a color, a crop or a size, so does the editor.
9. **The same on a phone.** Buttons are at least 44px and a picked piece's buttons are in the bar at the bottom, above the
   keyboard while typing. Nothing scrolls sideways. The bar with Publish never leaves the screen (in Rooms, a picked
   piece's row and the arranging rows stand over the Send bar while they are up: Chris, 31 Dec). Buttons never cover the
   words they are for.
10. **What failed is said once, in plain words, with what happens next.** Nothing is said when all went well.

## How it looks

- **Type:** Inter Tight for names and buttons, Gothic A1 for what is read. Never a third font: arrows, crosses and checks are
  drawn, not typed.
- **Color:** navy is what can be pressed, ink is what is read, white is the page, light gray is a panel. Alert red is only for
  an error, what is overdue, and taking something away. Light navy (#8fa5e6) is only for what does nothing now, and guide lines.
- **Chosen:** bold, with a navy line under it. Never a box, never color alone. A filled button is never a choice.
- **Filled navy:** the one main thing on a screen, once.
- **Never:** gray text (picture captions are the one exception: they are drawn as the site draws them, Chris, 28 Dec), transparency, shadows, round corners, middle dots or "..." in copy.
- **Icons:** thin lines, 24px square, square ends.
- **Words:** short, plain, Chris's own. American spelling. Never "lattice" or "Rail".
- **iPhone:** no Sanity UI text fields or checkboxes on a narrow screen. Typing is 16px, or the phone zooms in.

## Which part to use

| For | Use |
|---|---|
| Colors, fonts, the name over a field | `studio/tools/look.ts` |
| A button; an icon button; choices side by side | `RButton`, `IconButton`, `Group` in `studio/tools/button.tsx` |
| An icon or a grid's picture | `studio/tools/icons.tsx` |
| The top bar, with Undo and Redo | `studio/tools/ToolBar.tsx` |
| The list of pages or rooms; rows put in order by dragging | `studio/tools/DocList.tsx` (`onOrder`) |
| A page or piece as a whole: copy, unpublish, delete, its place | `studio/tools/pages/wholePage.ts` |
| Publish, for one document or a tab's two | `studio/tools/PublishButton.tsx` |
| Undo and Redo; a list's own steps | `studio/tools/undo.ts` |
| Title and the address that follows it | `useTitleAddress` in `studio/tools/pages/PageSettings.tsx` |
| Things put in order by dragging: down, side by side, or tiles (also inside a frame) | `studio/tools/useDrag.ts` |
| What a page and a post are both edited in: the scrolling page, the phone's bar, what is being typed or asked for | `useCanvas`, `CanvasFrame` in `studio/tools/pages/canvas.tsx` |
| A picked picture row's buttons | `rowButtons` in `studio/tools/pages/PickedPiece.tsx` |
| A piece of a page or post carried by mouse or finger | `studio/tools/pages/carry.ts` (held finger: `pages/hold.ts`) |
| Words of the site typed where they stand, outside a page (the Site tab) | `studio/tools/site/Words.tsx` (over `pages/TypeWords.tsx`) |
| Words drawn on the page when not typed in (headings, lists, quotes, links) | `DrawnWords`, `wordsCss` in `studio/tools/pages/DrawnWords.tsx` |
| Typing on the page; Bold, Italic, headings, lists, Quote, Link, and what a paste keeps | `TypeWords`, `WordTools` in `studio/tools/pages/TypeWords.tsx` |
| A picture row's heading and a picture's caption, typed where they stand | `RowWordsTyping` in `studio/tools/pages/RowWords.tsx` |
| Choosing a project or piece, by picture and name, with search | `studio/tools/WorkPicker.tsx` |
| A picture's link to a case study | `CaseLink` in `studio/tools/pages/CaseLink.tsx` |
| What a picked piece's button opens, over its bar | `BarPop` in `studio/tools/pages/BarPop.tsx` |
| Closing on Escape or a press outside, and which side of the button has room | `useAway`, `side` in `studio/tools/pop.ts` |
| A picture row's way of sharing its width, and its slot shape | `RowShape` in `studio/tools/pages/RowShape.tsx` |
| A picked piece's buttons: on it, or at the bottom of a phone | `OnPiece`, `PhoneTools` in `studio/tools/pages/PhoneChrome.tsx` |
| Text boxes | `FIELD` in `studio/tools/look.ts` (Rooms: `RoomsTextInput`, `RoomsTextArea`) |
| A grid to choose, its picture over its name | `studio/tools/GridButton.tsx` |
| What a plus can add, as drawings with names | `studio/tools/AddGrid.tsx` (Pages' plus, Rooms' Add a block and the plus on the page; a second group under its own name). What Rooms offers: `offers` in `rooms/blocksUi.ts`, one list for every plus |
| One switch with its words beside it, in Rooms | `studio/tools/rooms/Tick.tsx` |
| How a set of pictures fills pages, a new way each time | `src/lib/layout/mixSet.ts` |
| Showing pages full screen: keys, click, swipe, Escape | `src/lib/rooms/deck/present.ts` (the client's room and the Studio) |
| Saving pages as a PDF: a sheet each, through the browser's print window | `src/lib/rooms/deck/pdf.ts`, sheet sizes in `src/styles/room.css` ("on paper"). Its button is in Presentation's bar |
| Choosing work from the site: Pages' picture chooser (`Pictures`, with `add` where it only chooses) | `studio/tools/pages/Pictures.tsx`; Rooms' Media opens it through `studio/tools/rooms/FromSite.tsx` |
| Choosing or uploading a picture, or a box's video (Media); alt text; a Mosaic's or Gather's list of them | `Pictures`, `AltText` in `studio/tools/pages/Pictures.tsx` |
| Sending a video file to the video store | `studio/lib/uploadVideo.ts` |
| A link or video address under a piece | `BlockFields` in `studio/tools/pages/BlockFace.tsx` |
| Fields in Rooms | `RoomsTextInput`, `RoomsTextArea`, `RoomsCheckbox` |

Improve the part; never make a second version beside it. If a place cannot use it yet, tell Chris and add a line below.

## Still in two versions

| Part | Pages | Rooms |
|---|---|---|
| Choosing a grid on a computer (name beside the picture) | `pages/Bar.tsx` | `rooms/LayoutBar` (name under it, the shared button) |
| A picked piece's buttons on a phone | `pages/PhoneChrome.tsx` (`PhoneTools`) | `rooms/PhoneBlockBar`, `ArrangeSheet` (same buttons and look, their own holder); `PhonePageBar` |
| The panel of settings | `pages/PageSettings.tsx` (one long form) | `rooms/Drawer`, `SettingsRows` (the same right-hand panel, in rows); `rooms/composer/BlockPanel` for what was tapped on the page (a sheet from the bottom on a phone), which shows `rooms/BlockSettings` as an opened row of `rooms/BlockList` does |
| Carrying a piece | `pages/carry.ts`, `pages/feel.ts` | `rooms/Preview.tsx` `carry` in the Phone preview (same hold); thumbnails on `useDrag` |

Not on the shared parts at all (Sanity's own look): the plain form. The four tabs plan
(`docs/superpowers/specs/2026-12-25-studio-four-tabs-design.md`) replaces them.

## Before calling a UI change done

- Pictures of it at 1440 and 390 wide, looked at, not only taken. Chris sees pictures before anything new is built.
- Undo and Redo tried on it, and it works by finger.
- `node scripts/build-parts.mjs` if a shared part changed, and commit `public/parts/`.
