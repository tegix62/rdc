# Pages, part 3b: fewer words, same tool

Built on part 3 (branch claude/pages-part-3). Chris's rule: if the thing itself shows what it does, it needs no word,
no heading and no confirm; Undo is the safety net. This part takes only the cuts that need no new look. The gestures
(row bottom-edge drag for slot shapes, crop inside a slot, panel square beside a row, play mark on a video) wait for
the R6 mockups and are NOT in this part.

## Tasks

1. The chooser a plus opens shows Image and Text side by side and nothing else: no heading, no Cancel. A click or tap
   anywhere outside it, or Escape, closes it.
2. Choosing Text puts the cursor in the new box at once (typing mode, as part 2b's typing).
3. Delete or Backspace with pieces picked (and not typing) removes them, as Remove does. Double click on a box enters
   typing, as Edit does today for text. Keep the Edit and Remove buttons in the picked bar for now.
4. Select all goes from the bar. Shuffle with nothing picked shuffles every piece (exactly as Select all then Shuffle
   did). Shuffle is navy always now.
5. Grid goes from the bar. Clicking the lit Gerstner, Six or Tufte again hides the lines; clicking any grid shows them.
   The grid choice is still saved as before; only whether lines show is the switch.
6. Page settings goes from the bar. Clicking the page's title area on the canvas (the heading) when not typing opens
   the same Page settings. Keep a plain way in for a page with no heading: the page's name at the top of the page list
   entry opens it too.
7. The banners "This page has a dealt layout / loose pieces" with "Use the rows", and "This post has a layout" with
   "Clear the layout", go. The deals strip always starts with a first thumbnail that is the tidy rows (no layoutSpec);
   clicking it writes layoutSpec: undefined exactly as Use the rows / Clear the layout did, and Undo brings it back.

## Rules

- The dealer does not change: deal.ts, dealForPost.ts, lattices.ts, rng.ts. Goldens never re-recorded.
- Look rules from CLAUDE.md. No new words on screen.
- Update test-pages-tool.mjs and test-post-layout-view.mjs for every removed button and new behaviour (each task gets
  at least one check). Do not delete a check without replacing what it covered.
- Do not merge, deploy or open a pull request.

## Done (send all of it)

1. Every scripts/test-*.mjs touched, plus goldens, builder-*, studio-lib, schema-shape, blocks: pass, with counts.
2. npx sanity build in studio/ succeeds.
3. Screenshots at 1440x900: the bar, a plus open, the deals strip with the rows thumbnail first.
4. Anything not done, and why.
