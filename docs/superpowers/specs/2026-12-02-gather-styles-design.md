# Gather styles: the tidy rows, done properly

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

## Goals

- Fix items 1–8 above (except Adelante's lorem ipsum, which is Chris's to fix
  in Studio).
- The same layout for the same piece at the same window size, whether on a
  fresh load or reopened after other pieces were opened and closed.
- A clear split so a second style is one new file, not surgery.
- A repeatable audit that proves "never worse".

## Non-goals

- The page builder (another chat owns that).
- Building the cluster style now. The split only has to leave room for it.
- A style registry, settings, or switches in Studio.

## Anti-goals (a failure even if it works)

- **The opened piece changing size.** Chris: keeping it fixed is the
  priority. Everything else bends around it.
- The visitor's place on the page moving when a piece opens (the scroll
  anchor `scripts/test-gather.mjs` guards).
- Any audited case getting measurably worse.
- Grid order changing for pieces outside the set.

## Approaches considered

1. **Tune the current planners.** Smallest change, but it cannot fix item 1:
   three pieces cannot fill the band at any row size.
2. **A new planner as the first "style", plus a pocket rule. (Chosen.)**
   Chris saw hand-drawn comparisons of 1 and 2 in three scenarios (Chateau
   Seven, Hug a Mug, a wide DumpStat piece) and picked 2. It is the only one
   that closes the small-project hole, and it gives the base for future
   styles.
3. **Replace everything with one new planner.** Cleaner on paper; breaks
   "never worse" and risks the cases that work today.

A spike on the live page (one flag flipped in the browser) confirmed the
pocket rule: grid tiles rose into Chateau Seven's hole, the page got 231px
shorter, the opened piece did not move on screen, and nothing changed for
projects that already fill their space.

## The design

### 1. The split

Four parts with one job each:

| Part | Job | Where |
|---|---|---|
| **Who** | Which pieces are in the set, which is open, the block, each piece's kind and shape | `gather()` in `src/pages/portfolio.astro`, as today |
| **Style** | Given shapes and a space, say where each piece goes. No DOM, no measuring, no grid internals | new: `src/scripts/portfolio/style-rows.ts` |
| **Scorecard** | One function that judges any layout | new: `src/scripts/portfolio/score.ts` |
| **Grid** | Seats the style's answer in Isotope's masonry, levels or doesn't, fills pockets | `src/scripts/portfolio/rows.ts` (the masonry patch) |

**What a style receives** (plain numbers only):

- `space`: the rectangle beside the opened piece. Left x, top y, width, and
  the piece's foot y. On a phone, where the piece spans the grid, the space is
  the full width under the piece with no foot.
- `gridWidth`, `colW` (one underlying column) and `pad`, so rows that pass the
  foot can widen to the full grid.
- `pieces`, in order: `{id, aspect, kind}`. `aspect` comes from the
  `width`/`height` attributes on the picture, as `aspectOf()` does today,
  capped at 1.5 (`ROW_BOX_MAX`). `kind` is merch, wordmark or other
  (`rowKind()`).
- `viewportFoot`: the lowest y the set may reach and still sit in the window
  (today `opened.y + innerHeight - 160`). The existing rule that the whole set
  fits the window stays.
- Each piece also carries `near: true` when it is one of the opened piece's
  own shots. Those keep their place at the front of their kind, as
  `gather()` orders them today ("so they sit nearest the shirt").
- `seed`: the project's slug. Unused by the rows style; there so a noise-based
  style is repeatable.

**What a style returns:**

- `placements`: `{id, x, y, w, h}` for every piece.
- `columnEnds`: for each underlying column the style touched, the y where its
  pieces actually end. This is what makes the pocket rule work (section 3).

A style must be a pure function: the same input gives the same output. It is
then testable in plain Node without a browser.

### 2. The tidy rows style (the first style)

Starts from today's `planBand` (every way of breaking each kind into rows,
legible floor, size cap, kind order merch > other > wordmarks), with these
changes:

- **No poor last row.** Within a kind (after any `near` pieces, which stay
  first), pieces may be reordered by shape so
  every row lands near flush. A last row must reach at least 60% of the width;
  a layout that can't is scored down hard, not forbidden (so tiny projects
  still lay out). Reordering stays within a kind; kinds keep their order.
- **End short rather than stretch.** When the pieces can't fill to the foot
  at a size under the cap, the rows end where they end. The pocket rule fills
  the rest. No row grows past the cap to close a gap.
- **Rows past the foot widen.** If rows have to continue below the opened
  piece's foot (a short, wide piece), those rows run the full grid width
  instead of staying in the band. That removes the pocket under the piece.
  They still may not pass `viewportFoot`; if they would, rows shrink toward
  the legible floor first.
- **Phone floor.** On a phone, no row under 64px tall (wordmarks included);
  fewer pieces to a row instead.

Exact weights and thresholds are the builder's to tune against the scorecard,
within these rules.

### 3. The pocket rule

Today `gather()` flags the first tile after the set with `__pfClear`, and the
masonry patch levels every column to the tallest before placing it (the
"shelf"). That shelf is what leaves holes.

Change:

- Keep the shelf **above** the set (the head of the run). It is what makes
  the set read as one block.
- Drop the shelf **after** the set. Instead the grid sets each column's
  height from the style's `columnEnds` (and the opened piece's foot for its
  own columns), then lets masonry's normal shortest-column rule place the
  following tiles. They rise into the pockets beside short rows and under a
  short set.
- One constant, `POCKET_FILL`, in `rows.ts`. `false` restores the shelf.
- Applies in every view that uses the shared gather. On a phone there is no
  pocket (the piece spans the grid), so nothing changes there.
- The grid already fades other projects' tiles while a piece is open, which
  keeps risen tiles from reading as part of the set. This must be checked
  once with real images (screenshot-pages workflow, `real_images: true`).

### 4. The scorecard

One function, used in two places:

- **In the browser:** the new style's layout and today's (`planBand` /
  `simulateRows`) are both scored, and the better one is laid, as
  `planJustified` does now. The new style only wins when it scores better.
- **In the audit:** the same measures recorded per opening.

Measures (lower is better unless noted):

- empty space in the band: the gap under the rows plus room beside short rows,
  as a share of the band. **Space the pocket rule will fill counts as
  filled**, when `POCKET_FILL` is on and the space is at least one resting
  tile wide (two underlying columns) and as tall as the shortest resting
  tile that follows. Without that, the old planners (which grow rows toward
  the foot) would always beat a layout that ends short, and the end-short
  rule could never ship. In the audit the same measure is taken from the
  page after the following tiles are seated, so the audit sees what the
  visitor sees;
- worst row fill (higher is better);
- distance past the foot, counted three times;
- rows below the legible floor;
- kind order broken (merch smaller than other, other smaller than wordmarks).

How these combine into one number is the builder's call; it must be written
down next to the function. The set staying inside the window and nothing
overlapping are hard rules, not weighted measures.

### 5. Same layout every time

The grid's order is fixed at build time (`orderTiles` in
`src/lib/gridOrder.ts`) and only changes on the Shuffle button; fresh loads
already give the same layout. The difference appears when a piece is opened
after another was opened and closed. The style is pure, so the cause is in its
inputs: something the close doesn't put back (DOM order, column heights,
inline widths, a flag left on a tile). The builder finds which input differs
between "fresh" and "reopened", and makes closing restore it. Done when, for
every audited piece, a fresh open and an open after closing two other pieces
give the same set layout (positions relative to the grid, with the Shuffle
button untouched). Rounding inputs to whole pixels and fixed tie-breaking are
cheap insurance and also wanted.

### 6. Tidy-ups from the audit

- Credits caption: room under the last line (one 8px step) and line height
  that doesn't stack descenders on the next line; credits wrap on a phone
  instead of being cut off.
- The block's thumbnail sits on the same left edge as the rows at every width.

### 7. The audit, as the gate

- `scripts/audit-gather.mjs`: opens up to six pieces per project at 1440x900,
  1920x1080 and 390x844, in the All and Merch & Apparel views; records the
  scorecard per opening; checks stability as in section 5 (fresh, and after
  closing two other pieces); optional screenshots.
- `scripts/audit-gather-baseline.json`: today's numbers, recorded once before
  any layout change.
- A workflow (`.github/workflows/audit-gather.yml`) runs it against the
  preview on pushes that touch the gather files, with blank pictures like
  the other tests, and fails if any opening scores worse than its baseline
  (with a small allowance for rounding). The baseline is updated on purpose,
  in its own commit, when an improvement lands.
- The baseline stores the raw measures, not the combined score. The gate
  recomputes both sides with the current weights, so tuning the weights
  never silently moves the baseline. "Worse" means a worse combined score,
  or breaking a hard rule (outside the window, overlap, unstable).
- Pieces are matched across runs by `data-piece`, not their position in the
  list: opening a piece reorders the page, so positions shift within a run.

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
3. The split and the rows style, competing with today's planners.
4. The pocket rule, behind `POCKET_FILL`.
5. Tidy-ups.
6. Real-image check on the preview; Chris reviews; "live" is his call.

## Left to the builder

- Weights and thresholds in the style and the scorecard, within the rules
  above.
- How the style is unit-tested in Node (the repo has esbuild available).
- How `rows.ts` is trimmed once the old planners only serve as the baseline
  competitor.
