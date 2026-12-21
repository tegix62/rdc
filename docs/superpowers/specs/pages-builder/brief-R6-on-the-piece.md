# Brief: R6, settings on the piece (two mockups)

Write TWO files:
- docs/superpowers/specs/pages-builder/R6-01.dc.html  (computer, 1440 x 900)
- docs/superpowers/specs/pages-builder/R6-02.dc.html  (phone, 390 x 844, built on R5-02)

Read first, in full: CLAUDE.md; docs/superpowers/specs/2026-12-21-pages-builder-design.md; mockup-format.md (this
folder: look and file format, strict); R4-01.dc.html, R4-02.dc.html, R5-02.dc.html (copy their format, drag pattern,
look and page content). Read studio/schemaTypes/caseStudySections.ts (mediaRowSection, mediaImage, mediaVideo,
mediaTextItem) and studio/schemaTypes/videoFields.ts to see the fields these mockups replace.

## The idea

Chris: if he clicks a plus he already knows he is adding something, so nothing should say "What goes here". Carry that
everywhere: if the thing itself shows what it does, it needs no word, no heading, no form and no confirm. Undo is the
safety net. Settings move off forms and onto the piece they change.

## The bar, after

Shuffle, Gerstner, Six, Tufte, Free, Undo, Redo, Publish, and the deal thumbnails. Nothing else.
- Select all goes: Shuffle with nothing picked shuffles the whole page.
- Grid goes: clicking the lit Gerstner, Six or Tufte again hides the lines.
- Page settings goes: click the page title.
- Zoom out goes: pinch (draw a small "pinch" note only in the board's caption strip, never on the page).
- "Use the rows" / "Clear the layout" and their banners go: the first deal thumbnail is always the tidy rows.

## Adding

- A plus opens Image and Text side by side, nothing else. No heading, no Cancel; a click elsewhere closes it.
- Text puts the cursor in the new box at once.
- Dropping files (show it as a state you can trigger: a "Drop two files here" demo button in the caption strip) places
  them where they land; several make one row.
- Pasting a link (same demo button style) makes a video at that spot.

## On a picked piece

- Edit goes: double click (double tap) to type. Remove goes: Delete key, or drag off the page.
- Change image: drop a file on it.
- Row bottom edge drag (the key one): dragging a picked row's bottom edge snaps through Wide 2:1, Landscape 3:2, 5:4,
  Square, 4:5, 2:3, naming the shape beside the pointer while dragging; the slots become equal at that shape. Dragging
  back to where it started returns to each picture's own shape (show "Own shape").
- In equal slots, dragging a picture inside its slot crops it (the picture moves, the slot stays); double click puts
  it back whole.
- Edge to edge: drag the row's side past the margin; it snaps to the window edge. Drag back in to undo.
- Panel: one square, drawn in the open space beside a row that does not fill the width, filled with the current
  panel colour. Each click steps None, Light, Dark.
- With a whole row picked, Shuffle deals the pictures inside the row (Row, Grid, Cluster, Gather) and the deal
  thumbnails show them as pictures.
- Caption: click just under a picture and type.
- Links to: with a picture picked, paste a page link; or drag it onto a page name in the page list (computer only).
- Video: a play mark on the video itself; each tap steps Click to play, Poster with play button, Autoplay, drawn as
  the visitor will see it. A speaker mark beside it for Mute audio. Poster background is the same stepping square as
  Panel. Dropping a picture on the video sets the poster.
- Text: selecting words shows a small bar over them: Heading, Small heading, Bullets, Bold, Italic, Link. Click under
  the text to add Notes under the text.
- Alt text stays a field: one plain input in the bar when a picture is picked (plain input, never a Sanity field).

## Make clickable

R6-01: the bottom-edge drag with snapping and labels; crop inside a slot; panel square stepping; play mark stepping;
plus with Image/Text; a word selection bar on the paragraph; Shuffle with and without picks; Undo.
R6-02: the same on the phone at thumb size (44px targets), with the picked piece's few remaining actions in R5-02's
bottom bar (Alt text, Undo).

## When done

Do not merge, deploy or open a pull request. Commit the two files on your branch and push it. Reply with three short
lines per mockup, and list any setting above you could not find a home for on the piece.
