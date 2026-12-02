# Gather styles: one principle, a style per view

December 2026. Design for dialling in the portfolio "gather" (what happens on
/portfolio when a piece is opened), and for laying it out so other gather
styles can follow later.

## Why

The gather has become the signature of the site. Chris wants it to look
deliberate and polished for every project, at every screen size, and to be a
solid base that other gather *styles* can grow from (for example a messy
central cluster placed with seeded noise, in the spirit of the All view).
Clean and not over-engineered, but able to stand its ground.

## What the audit found (live site, blank stand-in pictures, 2026-12-02)

26 openings each at 1440 and 1920 in the All view, a few in Merch & Apparel,
a handful on a 390 phone. The audit script is in the session scratchpad and
becomes `scripts/audit-gather.mjs` (below).

1. A project with few pieces leaves a hole beside the opened piece (Chateau
   Seven, 3 pieces: rows end 216px short at 1440, up to 495px at 1920).
2. Short last rows: a lone piece at 12–17% of the row width (Two Point Oh,
   Adelante), two pieces at 27–33% (Hug a Mug), many at 50–56%.
3. A short, wide opened piece: the rows run 80–190px past its foot and leave
   a pocket under the piece (DumpStat).
4. Opening the same piece a second time in one visit can come out
   differently: 5 of 26 openings at each width changed when the piece was
   closed and opened again on the same page. Fresh loads are stable: 18
   pieces across all projects, three fresh loads each at 1440, came out
   identical (blank pictures). So the cause is state left over from the
   previous opening, not timing. Real pictures arriving at different speeds
   have not been checked.
5. Small projects still end short (Adelante 145–155px at 1440 on 2 of 6
   pieces).
6. Credits caption under the opened piece: tight leading, last line on the
   box's bottom edge; cut off on a phone.
7. Phone: wordmark rows 30–53px tall, too small to read.
8. The block's thumbnail left edge shifts with its width (8, 12 or 18px vs the
   rows at 12px).

Fine already: block and rows share an edge, nothing overlaps, no sideways
scroll, big projects mostly fill to the foot.

## The principle (from the Merch view)

Chris: the Merch gather "works great in its category (just needs
refinement)". What it does right is place each piece by its **relationship**
to the opened piece, not by filling a space:

- size follows closeness: the shirt biggest, its own shots next (half size),
  the rest of the project smaller ("three different sizes of tile");
- distance follows closeness: the shots hug the shirt, the rest grows outward;
- a target, not a feed: each piece is placed by what it is;
- the rest of the grid keeps its size; the piece snaps left, middle or right
  by where it was clicked.

So the reusable base is the **rings** around the opened piece: the opened
piece, its own shots, then the rest of its project by kind. Every view gets
its own style for showing "closer means bigger and nearer". Chris: "merch
should have its own special rule - really each view should", and build
things "so we can more deeply customize it into some unique views".

## Goals

- A base where each view has its own gather style, all fed the same rings.
- The All view's style rebuilt: the project fills the side of the opened
  piece, sized by ring.
- The same layout for the same piece at the same window size, whether on a
  fresh load or reopened after other pieces were opened and closed.
- Fix audit items 2, 3, 5–8 in the All view; item 1 is fixed by growing to
  fill (below); item 4 by section 5.
- A repeatable audit that proves "never worse".

## Non-goals

- New rules for Merch, Brand Identity or Projects. Each is a later round, one
  view at a time. This round Merch keeps its current behaviour, moved behind
  the split unchanged.
- Building the noisy cluster style. The split only has to leave room for it.
- The page builder (another chat owns that).
- A style registry, settings, or switches in Studio.

## Anti-goals (a failure even if it works)

- **The opened piece changing size.** Chris chose this as the priority.
- **Set pieces above or beneath the opened piece.** Chris: "No above or
  beneath. Just populating the side fully." In the All view the project's
  pieces go only in the side beside the piece, between the block and the
  piece's foot.
- The visitor's place on the page moving when a piece opens (the scroll
  anchor `scripts/test-gather.mjs` guards).
- Any audited case getting measurably worse.
- Grid order changing for pieces outside the set.

## Approaches considered

1. **Tune the current planners.** Smallest change; cannot fill a small
   project's side, and keeps the planners tangled in the grid library.
2. **A new planner as the first style, behind a clean split. (Chosen.)**
   Chris saw hand-drawn comparisons of 1 and 2 in three scenarios and picked
   2, and wants the split as a base for unique views.
3. **Replace everything with one new planner.** Breaks "never worse" and
   risks the cases that work today.

Considered and dropped: a **pocket rule** that let the next grid tiles rise
into the unused part of the side. A spike on the live page showed it works
mechanically (Chateau Seven's hole filled, the page 231px shorter, the opened
piece did not move), but it puts other projects' tiles beside the piece,
which conflicts with "just populating the side fully". The shelf after the set
stays as it is.

## The design

### 1. The split

| Part | Job | Where |
|---|---|---|
| **Who** | The rings: which pieces are in the set, which is open, its own shots, the rest by kind; each piece's shape | `gather()` in `src/pages/portfolio.astro`, as today |
| **Style** | Given the rings and the space, where each piece goes. No DOM, no measuring, no grid internals. One per view | new: `src/scripts/portfolio/styles/` (`rows.ts` for the All view, `merch.ts` for the Merch view) |
| **Scorecard** | One function that judges any layout | new: `src/scripts/portfolio/score.ts` |
| **Grid** | Seats the style's answer in Isotope's masonry | `src/scripts/portfolio/rows.ts` (the masonry patch), trimmed |

**What a style receives** (plain numbers only):

- `space`: the side beside the opened piece. Left x, top y (under the block),
  width, and the piece's foot y. On a phone, where the piece spans the grid,
  the space is the full width under the block, with `viewportFoot` as its
  limit.
- `colW` (one underlying column), `pad`, and `viewportFoot` (the lowest y the
  set may reach and still sit in the window; today
  `opened.y + innerHeight - 160`).
- `pieces`, in order, each `{id, aspect, kind, ring}`:
  - `aspect` from the picture's `width`/`height` attributes, as `aspectOf()`
    does today, capped at 1.5 (`ROW_BOX_MAX`);
  - `kind`: merch, wordmark or other (`rowKind()`);
  - `ring`: 1 for the opened piece's own shots, 2 for the rest of the
    project.
- `seed`: the project's slug, so a noise-based style is repeatable.
- `limit`: how many pieces may be shown; the rest are counted, not placed
  (section 2).

**What a style returns:** `placements` (`{id, x, y, w, h}` for every piece
shown) and `hidden` (the ids not shown).

A style is a pure function: the same input gives the same output, so it can
be tested in plain Node.

**How a view picks its style:** a plain map from view to style in one place.
The Merch style wraps today's merch placement (the near/minor rules in the
masonry patch) without changing its behaviour; how much of that logic moves
into `styles/merch.ts` now versus later is the builder's call, as long as the
merch tests pass unchanged.

### 2. The All view's rows style

Starts from today's `planBand` (every way of breaking each kind into rows,
legible floor, kind order merch > other > wordmarks), with these rules:

- **Only the side.** Every piece sits inside `space`: below the block, above
  the opened piece's foot, beside the piece. Nothing above, nothing beneath.
- **Grow to fill.** A small project's pieces grow until the side is full, past
  today's size cap, as far as their shapes allow without leaving the side.
  Some white can remain where shapes can't meet the edges (two pieces in one
  flush row may end short of the foot); the layout leaving the least is
  chosen. A piece may not grow taller than the opened piece's own shots
  would be in Merch terms; the builder sets the exact ceiling against the
  scorecard.
- **Ring order.** Ring 1 (the piece's own shots) comes first and is never
  smaller than ring 2's tallest row.
- **No poor last row.** Within a kind, ring 2 pieces may be reordered by shape
  so every row lands near flush. A last row must reach at least 60% of the
  width; a layout that can't is scored down hard, not forbidden.
- **When the side can't hold the project legibly** (a short, wide opened piece
  beside a big project, say 28 pieces in a 111px side): show as many as fit at
  the legible floor, in ring and kind order, and put the count of the rest on
  the block's button: "See the project +12". The project page has them all.
  This is Claude's proposal; Chris hasn't seen it yet, so the first preview
  must show him a case.
- **Phone.** The piece spans the screen, so the side is the strip under the
  block. Rows no shorter than 64px (wordmarks included), fewer pieces to a
  row instead; the set stays inside the window, with the same "+N" rule.

Exact weights and thresholds are the builder's to tune against the scorecard,
within these rules.

### 3. The shelf

Unchanged. The tile at the head of the set and the first tile after it both
level the columns, so the set has its own shelf and nothing from the rest of
the grid comes into the side.

### 4. The scorecard

One function, used in two places:

- **In the browser:** the new style's layout and today's (`planBand` /
  `simulateRows`) are both scored, and the better one is laid, as
  `planJustified` does now. The new style only wins when it scores better.
- **In the audit:** the same measures per opening, from the page as laid.

Measures (lower is better unless noted):

- empty space in the side: the gap under the rows plus room beside short rows,
  as a share of the side;
- worst row fill (higher is better);
- rows below the legible floor;
- ring or kind order broken (ring 1 smaller than ring 2; merch smaller than
  other; other smaller than wordmarks);
- pieces hidden behind "+N" (fewer is better).

Hard rules, not weights: nothing above or beneath the opened piece in the All
view, the set inside the window, nothing overlapping. How the measures combine
into one number is the builder's call, written down next to the function.

### 5. Same layout every time

The grid's order is fixed at build time (`orderTiles` in
`src/lib/gridOrder.ts`) and only changes on the Shuffle button. Fresh loads
already give the same layout (18 pieces, three fresh loads each at 1440, all
identical). The difference appears when a piece is opened after another was
opened and closed. The style is pure, so the cause is in its inputs:
something closing doesn't put back (DOM order, column heights, inline widths,
a flag left on a tile). The builder finds which input differs between "fresh"
and "reopened", and makes closing restore it. Done when, for every audited
piece, a fresh open and an open after closing two other pieces give the same
set layout (positions relative to the grid, Shuffle untouched). Rounding
inputs to whole pixels and fixed tie-breaking are wanted too.

### 6. Tidy-ups from the audit

- Credits caption: room under the last line (one 8px step) and line height
  that doesn't stack descenders on the next line; credits wrap on a phone
  instead of being cut off.
- The block's thumbnail sits on the same left edge as the rows at every width.

### 7. The audit, as the gate

- `scripts/audit-gather.mjs`: opens up to six pieces per project at 1440x900,
  1920x1080 and 390x844, in the All and Merch & Apparel views; records the
  scorecard per opening; checks stability as in section 5; optional
  screenshots.
- `scripts/audit-gather-baseline.json`: today's raw measures, recorded once
  before any layout change.
- `.github/workflows/audit-gather.yml` runs it against the preview on pushes
  that touch the gather files, with blank pictures like the other tests. It
  recomputes both sides with the current weights and fails if any opening
  scores worse than its baseline (small allowance for rounding) or breaks a
  hard rule. The baseline is updated on purpose, in its own commit, when an
  improvement lands.
- The Merch view must come out identical to its baseline this round (its
  style is a move, not a change).
- Pieces are matched by `data-piece`, not their position in the list:
  opening a piece reorders the page.

## Constraints

- Push to `main` and the session branch; no pull request unless asked.
  `main` deploys the preview; live only when Chris says "live".
- Tests never download real pictures (`scripts/lib/test-images-off.mjs`); no
  scheduled workflows that download pictures. Real images by hand only, via
  `screenshot-pages` with `real_images: true`.
- This cloud environment can't reach the preview host or the Sanity API, so it
  can't build the site locally. Checks run against the live site from here,
  and against the preview through GitHub workflows.
- Existing tests must still pass: `test-gather`, `test-shared-gather`,
  `test-portfolio-filters`, `check-grid-spacing`, and the merch-view tests.

## Order of work

1. Audit script and baseline (no layout change).
2. Stability (section 5), so later comparisons are trustworthy.
3. The split: the rings from `gather()`, the view-to-style map, the Merch
   style as a move (identical results).
4. The All view's rows style, competing with today's planners.
5. Tidy-ups.
6. Real-image check on the preview, including a "+N" case; Chris reviews;
   "live" is his call.

## Left to the builder

- Weights and thresholds in the style and the scorecard, within the rules
  above, including the grow-to-fill ceiling.
- How styles are unit-tested in Node (the repo has esbuild available).
- How much merch logic moves into `styles/merch.ts` this round.
- How `rows.ts` is trimmed once the old planners only serve as the baseline
  competitor.
