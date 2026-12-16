# Post deal: every lattice, the strip's controls, the header image as a picture box

**Status:** for Chris's approval, 2026-12-16. Where the earlier docs disagree, the newest wins: `2026-12-10-one-layout-engine-design.md`, then `2026-12-09-deal-from-a-post-design.md`, `2026-12-07-post-layout-view-design.md`, `2026-12-06-layout-tool-design.md`. This reverses two lines of the 9 Dec doc on purpose: "picking a lattice for him" (non-goal) and "no settings panel", `loose` 0.

## Intent

Chris opened Layout on two posts and the deal looked wrong: "0 pictures" on a post whose only picture is its header, which the view never draws; and four candidates that were variations of one 1/2/3-column grid. The engine can use every lattice; only the post's Deal panel held it to one. The panel should work like the Layouts tool's strip.

## Goals

1. The Deal panel has labelled rows of small buttons, as in the Layouts tool: **Lattice** (Post, Gerstner, Six, Rail, Room, Chris's own), **Pieces** (count steppers for text boxes, pictures, videos, filled from the post; Chris adjusts), **Text amount** (Little / Some / Lots), **Loose** slider, **Deal**.
2. There is a **default lattice**, the one Chris already sets in the Layouts tool (`rdc.layouts.defaultLattice`; falls back to Post). The Deal panel opens on it. All four candidates deal on the chosen lattice.
3. A post's **header image is a picture box**: counted by the deal, drawn in the Layout view, draggable and swappable like any picture. On the page it fills its box instead of a banner above the grid. Posts with no layout keep the banner.
4. Text box heights in the deal come from the post's **real words**, not placeholder text.
5. The counts line says where counts come from: "1 picture (header image), 0 in the body, 1299 words".
6. "Use this" says why it is greyed ("Pick a layout above").

## Non-goals

Sets and sketches (separate from Layouts); screen formats and page breaks on posts; phone layouts; scoring or ranking candidates; changing `deal()` output (goldens stay identical); a changed look (square edges, 1px rules, no transparency).

## Anti-goals

The view and the page disagree (one placement function, `postCells`, takes the header image); a kept layout changed from a post (edits stay the post's own copy); assets or text stored in the layout; a re-deal that drops pinned or locked boxes.

## Constraints

- `deal()` already takes any lattice, `loose` and `amount`; the page and view read widths from the layout's own lattice (`latticeDef` travels inside custom layouts).
- Pins are `{bodyKey: boxId}`; the header image has no body key, so it gets a fixed virtual key (`header`), stored like any pin, no asset in the layout.
- Held boxes (pinned or locked) live on one lattice: when there are any, the deal stays on that layout's lattice and the Lattice row says so.
- The blank band above shorter candidates was vertical centring in stretched buttons, not the lattice's header strip (thumbnails already start at their topmost box). Candidates draw from the top. A fresh deal also uses a header floor of 0, which is harmless.
- The 4-candidate fit test stays one function (`postFits`); "doesn't fit" tags stay until the dealer retries smarter. If counts are set below what the post holds, candidates are tagged.
- The 9 Dec rule stays: nothing re-deals by itself.

## Approaches

- **A. Panel with the strip's controls; header image injected as a virtual first picture in `postCells` and the inventory (chosen).** Everything downstream (view, pins, drag) sees it unchanged.
- B. A special header box kind the dealer always puts first. More dealer change; the image cannot move. Rejected.
- C. Header image always in the first box, no dragging. Takes away control the view has. Rejected.
- For lattices: a spread across all lattices by default was considered; Chris chose a default lattice.

## Left to the builder

Stepper and slider layout; how a custom lattice's name is shown; the exact `header` pin handling in `pinTakes`; checking page column widths on Gerstner and Rail.

## Testing

Pure tests: inventory with a header image; `postCells` places it first and honours its pin; deal on each built-in lattice fits; real-text measurement agrees with the page's `textRows`; existing deal and layout goldens unchanged. Browser check of the Layout view for the Brand Identity post (1 picture, 1299 words).
