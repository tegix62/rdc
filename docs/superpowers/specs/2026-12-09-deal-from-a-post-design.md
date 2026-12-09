# Deal from a post: design

**Status:** approved by Chris 2026-12-09 ("you can do 'doesn't fit' but I am hoping we eventually make it always fit"; the word count is tuned later, ship the 140 now). Direction A chosen in conversation ("a keep going" after the A/B question; the adjust-only-when-asked behaviour is my call).

## Intent

Chris (2026-12-08): "we're guessing with how many text and images are going to be in it. If I can look at a blog post and at least know how much text is going to be in it … you could deal me grids that are near perfect to that information."

Today the Layouts tool deals from an inventory typed by hand (headings, text boxes, images, videos, sketches) and a three-step text amount. A real post already knows its counts and its text length. The change: **deal for a post from the post's own content**, so the first grids he sees already fit it, and the deal follows the post when he adds or removes pictures.

## Goals

- A **Deal for this post** control in the post's Layout view (`studio/components/PostLayoutView.tsx`) that reads the post and deals grids on the post's lattice.
- The inventory comes from the post: title/headings, picture count, video/embed count, and text volume (words), not a typed guess.
- A few **candidate grids** he can flip through (same inventory, different seeds), each shown placed with the real text and pictures, as the view already does.
- Choosing one puts it on the post (as "Use on post" does today); boxes he has **locked or pinned stay** and the rest is dealt around them (`deal`'s `fixed`).
- When the post changes (a picture added or removed, text grows), the view says the counts have changed and offers **Re-deal for the new counts**. It never re-deals by itself.

## Non-goals

- Dealing automatically as he types.
- Phone layouts; room decks (they have their own dealer).
- Exact text measurement: the page estimates (`textRows`), so "near perfect" means the estimate agrees with the page, not pixels.
- New lattices; picking a lattice for him (the post's current lattice is used, or the Post lattice if none).
- A settings panel. Same Studio look: square edges, 1px rules, no transparency.

## Anti-goals

- The view and the page disagree: one placement function (`postFlow`), as in the Layout view design.
- A re-deal that throws away his pinned boxes or reshuffles a layout he has settled.
- Assets or text stored in the layout (the layout holds boxes, pins and ids only).

## Constraints (found in the project)

- `deal()` (`src/lib/layout/deal.ts`) takes `{lattice, inventory, seed, loose, amount, measure, fixed?, headerFloor?}`. `inventory` counts boxes (head, text, image, video, sketches = tiles), so text *boxes*, not paragraphs. `amount` is `little|some|lots`.
- `postFlow.ts` (`postCells`, `fitHeights`, `textRows`, `shareText`) places a post on a layout and shrinks text boxes to their text; `postBaseline` keeps text on the half-unit baseline.
- Pins live in `layout.pins` (body `_key` → box id). Boxes have optional ids.
- The Layout view already reads the post's live draft.

## Approaches considered

- **A. In the post's Layout view (chosen).** Counts, grid and writing together. Reuses the view's live draft and placement.
- **B. In the Layouts tool**: pick a post, its counts fill the inventory, deal and save. Less to build; re-fill and re-deal on every change, away from the writing.
- **C. A deal that scores candidates against the text and keeps the best.** Rejected: the dealer never scores or ranks by design (`deal.ts` header); candidates are chance, he chooses.

## The design

### Reading the post: `postInventory(post)`

A pure function in `src/lib/layout/postInventory.ts`, returning `{inventory, amount, words}`:
- `head`: 1 (the title block) plus one per heading-level block the post marks as a display heading (builder: check what the post body exposes).
- `image`: body pictures; `video`: video and embed blocks; `sketches`: 0 (a post's grid sections are not dealt here).
- `words`: total words of body paragraphs.
- `text` (boxes): `clamp(round(words / 140), 1, 4)`; `amount`: from words per box (<90 little, <200 some, else lots). *(My call: 140 words is about one comfortable box of body text on the Post lattice; the builder tunes it against the estimate.)*

### Dealing: `dealForPost`

`dealForPost({post, lattice, seed, loose, fixed})` builds the inventory, calls `deal`, then **fits** each text box to the real text with the same `postCells`/`fitHeights` the page uses and rejects (by skipping to the next seed, up to 12 tries per candidate) a layout where text overflows the last text box or a picture is left unplaced. It does not rank beyond those two hard failures.

### The control

In the Layout view: **Deal for this post** shows 4 candidate thumbnails (seeds from one base seed) above the grid; clicking one previews it in the view; **Use this** writes it to the post's `layoutSpec` (fixed/pinned boxes kept). **Deal again** draws 4 more. A one-line note shows the counts used ("1 heading, 6 pictures, 480 words").

### When the post changes

The view compares the counts now to the counts the layout was dealt for (stored as the layout's `inventory`). If they differ it shows "The post now has 7 pictures; this layout was dealt for 6." with **Re-deal for the new counts**. Re-deal keeps locked and pinned boxes (`fixed`).

## Left to the builder

- Exact heading detection, the 140-word constant and the amount thresholds, tuned against `textRows`.
- Candidate thumbnail rendering (reuse the Layouts tool's if exported).
- Where the counts line and the mismatch note sit.

## Testing

Pure-function tests for `postInventory` and `dealForPost` (no overflow, every picture placed over many seeds and post shapes, pinned boxes survive a re-deal, no `hand`-style regressions in existing layout tests); a browser check of the Layout view on the Studio demo if one exists, else unit coverage only.

## Calls I made (from the builder check; correct any you disagree with)

1. **A candidate is acceptable when** every picture in the post lands in a box (none left in the list below the grid) and no text piece is left in the list below the last text box, measured with the page's own `postCells` after pins. Layout height is capped at the dealer's own limit. If all 12 tries for a slot fail, that slot is shown with a "doesn't fit" tag rather than hidden, and fewer than 4 candidates is fine.
2. **Counts-changed note:** a layout dealt by this feature records the counts it was dealt for in the layout's inventory (it already holds one). A layout from the picker, or one whose boxes were edited by hand, shows no note: the control simply offers "Deal for this post". With no layout at all, the Layout view shows the existing line plus the Deal control. No change to the `Layout` type.
3. **Held boxes:** a re-deal holds boxes that carry a pin or are `locked`, with position, size and kind. Held pictures count against the inventory, so the remainder is dealt around them. Pins carry over (`ensureIds` applied); a pin whose body item no longer exists is dropped.
4. **Use this** keeps the existing "pins are dropped" confirm only when the new layout would drop a pin; with held boxes kept there is usually nothing to confirm. Mirror/flip is baked into held boxes first (`bakeView`), as the picker does.
5. **Counts by body type:** `image` = pictures, `embed` = video/embed boxes, other non-text blocks do not get a box (they are placed as the page places them). The builder reads `postPieces` for the exact mapping.
6. **`loose` is 0** (nothing off the lattice); the lattice is the layout's own (`latticeDef` when it has one), else the named Post lattice.
7. **Acceptance:** no measurable target beyond calls 1; the 140-word figure ships as a constant with a test showing every sample post in the repo deals acceptably over 50 seeds.

## Chris's direction on approval

- "Doesn't fit" tags are acceptable for now; the goal is that candidates **always fit** eventually. The builder keeps the fit test a single function so a later stage can make the dealer retry smarter (grow rows, change box counts) until nothing is tagged.
- The 140-word constant is a starting value, to be tuned with him later.
