# Pages, part 4: the phone

Look: `docs/superpowers/specs/pages-builder/R5-02.dc.html` (the one to build), with the computer view of
`R5-01.dc.html` behind its Computer switch. Spec: `docs/superpowers/specs/2026-12-21-pages-builder-design.md`.
Parts 1 to 3b are built; this starts from part 3b (merged to main). Part 3b removed words from the bar; the phone
follows 3b, not R5-02, wherever the two differ. The R6 gestures (row bottom-edge drag, crop in a slot, panel square,
play mark) are not in this part; they come to computer and phone together later.

## Why

Chris: "For the phone, I want the experience to be pretty much the same as on desktop ... I don't want the phone to feel
like an outdated experience in comparison." Today a narrow screen gets `PhoneStack`: a list of blocks with Move up and
Move down. That goes. The phone gets the builder.

## What the phone shows (R5-02)

- Top: Pages (opens the page list full screen; a tap on a page opens it and closes the list), the page's title, and a
  switch Computer / Phone. Phone is on when Pages opens on a narrow screen.
- Phone: the canvas is the page as a phone visitor sees it, drawn by the site's own phone rules (rows stack or scroll
  as the site does at 390 wide, loose pieces in page order, as `LayoutPost` stacks them), with the grid behind it
  when Grid is on.
- Computer: the computer page drawn at the phone's width (as Zoom out on a computer), with everything below still
  working. A Zoom in button beside the switch shows it at full size, scrolled sideways.
- Bottom, where a thumb reaches: the deals strip, then one row of tools that scrolls sideways, never a menu inside a
  menu: Shuffle, Gerstner, Six, Tufte, Free, Undo, Redo, Publish (part 3b's bar; Page settings opens from the page
  heading, a lit grid tapped again hides the lines, Shuffle with nothing picked shuffles everything). Buttons at least
  44px tall. The last button is never cut off without the row showing it scrolls (it ends with space, not mid-word).
- When something is picked, its own actions replace the tools in that row (the same ones the computer bar shows for
  it: Remove, Change image, Edge to edge, Panel None/Light/Dark, the video settings, Snap to grid). Tapping empty
  page drops the pick and brings the tools back.

## Touch

- Tap a piece to pick it. With one picked, tapping another adds it (there is no shift key). Tap a picked piece again
  to drop it from the pick.
- Drag a picked piece with a finger (6px threshold), as on a computer: onto a row with room it joins it, elsewhere it
  is loose. On Phone the page is in page order, so dragging a row up or down changes the order of the sections (which
  the computer page follows too); say so in the report if that turns out wrong.
- An unpicked piece never takes the finger: the page scrolls.
- The pluses (part 3) are where something can be added, at least 44px to tap; a tap opens the same chooser as part
  3b (Image and Text, the other blocks under them, no heading, no Cancel).
- A double tap on a box types in it, as a double click does on a computer. There is no Delete key: Remove stays in
  the picked actions.
- Typing in a box works as on a computer; the keyboard must not cover the line being typed (scroll it into view).

## Rules

- Same words as the computer; Computer and Phone are new and Chris has seen them in R5-02.
- On narrow screens use plain inputs, never Sanity UI text fields (CLAUDE.md: they leave the top of the page unpainted
  on iOS Safari). That covers Page settings.
- Look rules from CLAUDE.md. Layout work in `src/lib/layout` or `src/lib/builder`, not a Studio-only copy.
- The dealer does not change: `deal.ts`, `dealForPost.ts`, `lattices.ts`, `rng.ts`. Goldens are never re-recorded.
- Remove `PhoneStack` and its Move up / Move down once nothing uses it.
- Do not merge, deploy or open a pull request.

## Done (send all of it)

1. Goldens and every `scripts/test-*.mjs` touched pass; new checks in `test-pages-tool.mjs` at 390x844 with touch
   (Playwright `hasTouch`): tap picks, a second tap adds, empty tap drops; a picked piece drags and writes one patch; an
   unpicked piece lets the page scroll; a plus opens the chooser; the tools row and the picked actions swap; Computer /
   Phone switches without writing anything; Page settings uses plain inputs.
2. `npx sanity build` in `studio/` succeeds; `grep -r PhoneStack studio` finds nothing.
3. Screenshots at 390x844 (iPhone 13 in Playwright), beside R5-02 at the same size: a case study on Phone, the same on
   Computer, a picked picture with its actions, a post.
4. A list of anything not done.
