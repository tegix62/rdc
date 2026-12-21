# Brief: R5, Pages on a phone (two mockups)

Write TWO files:
- docs/superpowers/specs/pages-builder/R5-01.dc.html
- docs/superpowers/specs/pages-builder/R5-02.dc.html

Read first, in full: CLAUDE.md; docs/superpowers/specs/2026-12-21-pages-builder-design.md; mockup-format.md (in this
folder: the look and the file format, strict); R4-01.dc.html and R4-02.dc.html (the builder on a computer, which Chris
likes; copy their format, their drag pattern, their look).

Board size for both: 390 x 844, an iPhone held upright (`$preview` {"width":390,"height":844}; root div exactly 390x844,
overflow hidden).

## What Chris asked for

"For the phone, I want the experience to be pretty much the same as on desktop." Pages should feel like a site builder
anyone could pick up ("dummy simple", like Cargo). Today the phone gets an old list of blocks with Move up and Move down;
that is what he does not want. He likes the blank canvas with a plus wherever something can be added.

## The same things as R4, fitted to a thumb

- The page is the canvas, on its grid (Grid on shows columns and baseline behind everything), with the same pieces as
  R4-01: a heading, a paragraph, rows of pictures by the media row rules, an Edge to edge row, two loose pieces.
- Tap a piece to pick it (navy outline). Tap more to pick more (no shift key on a phone: once one is picked, taps add).
  Tap empty page to drop the picks.
- Plus signs (drawn: two navy bars, 2px, 16px across, no words) where something can be added: beside a row with room,
  between rows, at the end of the page. A tap opens the same chooser as R4 (Image, Text, Cancel).
- Drag a picked piece with a finger (pointer events, 6px threshold) to move it, as in R4-02: onto a row with room it
  joins it; elsewhere it is loose on the grid.
- The tools are the same words as R4: Page settings, Shuffle, Select all, Gerstner, Six, Tufte, Grid, Zoom out, Undo,
  Redo, Publish, and the deals strip. Put them where a thumb reaches (the bottom), all on screen or one swipe sideways
  in a single row; never a menu inside a menu.
- When a piece is picked, its own actions (Edit, Remove, Change image, Edge to edge, Panel: None, Light, Dark) replace
  the tools in that bottom bar until it is dropped.
- The page list (Home, Work, Pages, Blog) is one tap away from the top, full screen, and one tap back.

## The one question the two mockups answer

A computer page is 1440 wide; a phone is 390. What does the canvas show?

- R5-01, "the computer page, held small": the canvas is the computer page scaled to the phone's width (as Zoom out on a
  computer), so what Chris arranges is exactly what a computer visitor sees. Pinch or a Zoom in button to work close.
- R5-02, "the phone page": the canvas is the page as a phone visitor sees it (rows stacked full width, loose pieces in
  page order, as the site stacks them), and everything above works on that. A plain switch at the top, Computer / Phone,
  shows the other.

Make both fully clickable: pick, multi-pick, Shuffle moves picked pieces, a plus adds a picture, Undo.

## When done

Do not merge, deploy or open a pull request. Commit the two files on your branch and push it. Reply with three short
lines per mockup: its name, what Chris sees, what it feels like to use. The coach chat puts them on Chris's canvas.
