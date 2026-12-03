# Gather Styles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the portfolio gather a shared base (the rings, a style per view, one scorecard, an audit gate) and rebuild the All view's style so a project fills the side of the opened piece, sized by ring.

**Architecture:** `gather()` already decides who is in the set; it gains a ring mark on each piece. A style is a pure TypeScript function from plain numbers to placements (`src/scripts/portfolio/styles/`). The masonry patch in `rows.ts` asks the view's style, scores its answer against today's planners with `score.ts`, and seats the better one. A Playwright audit records the same measures on the real page and fails a push that makes any opening worse.

**Tech Stack:** Astro 7, TypeScript, Isotope 3.0.6 masonry, esbuild (unit tests bundle TS, as `scripts/test-grid-order.mjs` does), Playwright 1.56 (browser tests, CI only via workflows), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-02-gather-styles-design.md`

## Global Constraints

- The opened piece never changes size.
- All view: set pieces only in the side beside the opened piece, between the block's bottom and the piece's foot. Nothing above, nothing beneath.
- The set stays inside the window (`opened.y + innerHeight - 160`, as today). Nothing overlaps.
- The Merch view's layout is unchanged this round: identical to its audit baseline.
- Push to `main` (deploys the preview) and to `claude/ecstatic-wozniak-qgvvey`. No pull request. Live only when Chris says "live".
- Tests never download real pictures: every Playwright run uses `NODE_OPTIONS=--import=scripts/lib/test-images-off.mjs` (workflows set it). No scheduled workflows that download pictures.
- This container reaches `https://rumeaudesign.co` but not the preview or Sanity, and can't build the site. Browser checks of new code run on the preview through workflows after a push to `main`.
- Commit messages end with the session attribution lines; no model names in commits.
- Write comments in the repo's existing voice: why, with Chris's words where they decided something.

## Where this plan narrows the spec

- The spec gives a style a `limit` input; here the style decides what to hold back itself and returns `hidden`. One fewer number to keep in step.
- The spec has the phone go through the rows style. On a phone the piece's own shots still hug it, so the side is not one clean rectangle; the phone keeps today's planner and gains the 64px floor and the "+N" count (Task 7). The phone's own style is a later round, like Merch's.
- The grow-to-fill ceiling starts at half the opened piece's height (a shirt's own shot is half a shirt in the Merch view).

## Review Focus

1. **A project with one piece besides the opened one.** It should grow to the ceiling and sit at the top-left of the side, not stretch or vanish. Test in Task 5.
2. **A piece with no `width`/`height` on its picture.** Aspect falls back to 1 (as `aspectOf()` does); the style must not produce NaN sizes. Test in Task 5.
3. **Window shorter than the block plus one legible row** (a laptop at 1280x650). Everything goes behind "+N" rather than overflowing the window or the side. Test in Task 5.
4. **Shuffle, then open.** The reopen fix must not assume the build's order; after Shuffle, fresh and reopened layouts still match each other. Test in Task 3.
5. **Closing a gather that hid pieces behind "+N".** The held pieces must come back in the resting grid, visible and clickable, and "+N" must go. Test in Task 6.

---

### Task 1: The scorecard

**Files:**
- Create: `src/scripts/portfolio/styles/types.ts`
- Create: `src/scripts/portfolio/score.ts`
- Test: `scripts/test-gather-score.mjs`
- Modify: `.github/workflows/build-check.yml` (add `- run: node scripts/test-gather-score.mjs` next to `test-grid-order.mjs`, with a one-line comment)

**Interfaces:**
- Produces, in `styles/types.ts`:
  ```ts
  export type Kind = 'merch' | 'mark' | 'other';
  export type Piece = {id: string; aspect: number; kind: Kind; ring: 1 | 2};
  // The side beside the opened piece. y is the block's bottom, foot the opened piece's foot.
  export type Space = {x: number; y: number; w: number; foot: number};
  export type StyleInput = {
    space: Space; colW: number; pad: number;
    viewportFoot: number;   // lowest y the set may reach
    ceiling: number;        // tallest a row may grow (Task 5 sets it)
    pieces: Piece[];        // in gather order
    seed: string;           // project slug
  };
  export type Placement = {id: string; x: number; y: number; w: number; h: number};
  export type StyleOutput = {placements: Placement[]; hidden: string[]};
  export type Style = (input: StyleInput) => StyleOutput;
  ```
- Produces, in `score.ts`:
  ```ts
  export const FLOOR: Record<Kind, number>;      // × colW: merch 0.9, other 0.9, mark 0.55 (planBand's floorOf)
  export type Measures = {
    emptyShare: number;   // (side area − placed area) / side area, side = space.w × (space.foot − space.y)
    worstFill: number;    // lowest row width / space.w, 0..1 (rows = placements sharing a top within 2px)
    belowFloor: number;   // rows shorter than FLOOR[kind] × colW
    orderBroken: number;  // count of: ring 1 row shorter than the tallest ring 2 row; merch < other; other < mark (mean row heights)
    hidden: number;       // output.hidden.length
    outsideSide: number;  // placements not inside space (2px allowance)
    pastWindow: number;   // placements whose bottom > viewportFoot + 1
    overlaps: number;     // placement pairs overlapping by more than 2px both ways
  };
  export function measure(input: StyleInput, output: StyleOutput): Measures;
  export function total(m: Measures): number;            // lower is better
  export function hardFailures(m: Measures): string[];   // names of outsideSide/pastWindow/overlaps when > 0
  ```

- [ ] **Step 1: Write the failing test** `scripts/test-gather-score.mjs`, built like `scripts/test-grid-order.mjs` (esbuild bundles `src/scripts/portfolio/score.ts` into `node_modules/.cache/gather-score/`, then imports it). Fixture: `space = {x: 0, y: 100, w: 800, foot: 500}`, `colW = 100`. Cases:
  - `full`: one row of two placements filling 800×400 → `emptyShare === 0`, `worstFill === 1`, `hardFailures` empty.
  - `half`: one placement 400×400 → `emptyShare === 0.5`, `worstFill === 0.5`.
  - `beneath`: a placement at y 520 → `outsideSide === 1`, `hardFailures` includes `'outsideSide'`.
  - `overlap`: two placements sharing 10px both ways → `overlaps === 1`.
  - `order`: ring 1 row 80 tall, ring 2 row 120 tall → `orderBroken >= 1`.
  - `total` is lower for `full` than `half`.
- [ ] **Step 2: Run** `npm install` (once), then `node scripts/test-gather-score.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Write `types.ts` and `score.ts`.** `total` starts as `emptyShare + 0.5 * (1 − worstFill) + belowFloor + 0.5 * orderBroken + 0.05 * hidden`; write the weights and why in a comment above it (the spec leaves them to the builder and requires them written down).
- [ ] **Step 4: Run** `node scripts/test-gather-score.mjs`. Expected: all `ok`, exit 0.
- [ ] **Step 5: Commit** `feat(portfolio): one scorecard for any gather layout`.

---

### Task 2: The audit, its baseline and its workflow

**Files:**
- Create: `scripts/audit-gather.mjs`
- Create: `scripts/audit-gather-baseline.json`
- Create: `.github/workflows/audit-gather.yml`

**Interfaces:**
- Consumes: `measure`, `total`, `hardFailures` from `score.ts` (Task 1), bundled with esbuild to an IIFE and injected with `page.addInitScript` as `window.__gatherScore`.
- Produces: `node scripts/audit-gather.mjs <base-url> [--record] [--gate] [--shots <dir>]`. Baseline JSON: `{ "<view>|<WxH>|<data-piece>": Measures }`, views `all` and `merch`.

The working draft is `/tmp/claude-0/-home-user-rdc/b953ba3f-18dd-508c-bc05-59b29958eeb4/scratchpad/audit.mjs` if it still exists. The rules that matter:
- Sizes 1440x900, 1920x1080, 390x844; views All (no filter) and Merch & Apparel (`.pf-btn[data-filter=".merch-apparel"]`).
- Up to six pieces per project (not case-study tiles), spread evenly through the project, chosen by `data-piece`.
- **Each opening on a fresh page** (opening reorders the page, so a shared page carries state between openings).
- Measures read from the laid page: `space` from the block's bottom (`.pf-item.is-card`), the opened piece (`.is-expanded`) and the side it sits beside; placements from `.is-sibling` tiles; `viewportFoot` from the opened piece's top + `innerHeight − 160`. Passed to `__gatherScore.measure`.
- `--record` writes the baseline. `--gate` compares: an opening fails if `total(now) > total(baseline) + 0.02`, or `hardFailures(now)` has anything `hardFailures(baseline)` lacked. Merch openings fail on any change to `total` beyond 0.001. Print every failure again at the end (see the note in `scripts/test-gather.mjs` on log tails).

- [ ] **Step 1: Write `scripts/audit-gather.mjs`.**
- [ ] **Step 2: Run it against live with `--record`**, under `NODE_OPTIONS=--import=$PWD/scripts/lib/test-images-off.mjs` (install `playwright@1.56.0` with `--no-save` if `import('playwright')` fails). Expected: the baseline file written, more than 60 openings, the Chateau Seven openings showing `emptyShare` above 0.3.
- [ ] **Step 3: Run it again with `--gate` against live.** Expected: exit 0, no failures (same site, same numbers).
- [ ] **Step 4: Write `.github/workflows/audit-gather.yml`**, modelled on `test-gather.yml`: `workflow_dispatch` (input `base_url`) and `push` on paths `src/scripts/portfolio/**`, `src/pages/portfolio.astro`, `src/styles/parts/05-portfolio-grid.css`, `src/styles/parts/11-portfolio-labels.css`, `src/styles/parts/21-tidy.css`, `scripts/audit-gather.mjs`, `scripts/audit-gather-baseline.json`, `.github/workflows/audit-gather.yml`. Same steps: images-off guard, `sleep 150`, run with `--gate`, publish to the run summary. `timeout-minutes: 25`.
- [ ] **Step 5: Commit** `test(portfolio): gather audit and its baseline - the never-worse gate`, then push to the session branch and `main`. Expected: the workflow runs on the preview and passes.

---

### Task 3: The same layout when a piece is reopened

**Files:**
- Create: `scripts/test-gather-reopen.mjs`
- Modify: `.github/workflows/test-gather.yml` (run it after `test-gather.mjs`; add its path to `push.paths`)
- Modify: `src/pages/portfolio.astro` (closing: `clearFamily`, `restoreOrder`, `clearShelves`, near lines 1420–1545), and `src/scripts/portfolio/rows.ts` if the leftover state lives there

**Interfaces:**
- Produces: `node scripts/test-gather-reopen.mjs <base-url>`.

- [ ] **Step 1: Write the failing test.** At 1440x900, for one piece from each project (by `data-piece`): open it on a fresh page and record the signature (each `.is-sibling, .is-expanded, .is-card` tile's `data-piece, left, top, width`, relative to `#pf-grid`, sorted). On a second fresh page, open and close two other projects' pieces, then open the same piece. `check('<piece> reopens the same', sigA === sigB)`. A second pass does the same after pressing Shuffle once on both pages, so both start from the same order (Review Focus 4: compare reopened with fresh after the same Shuffle, never with the build's order).
- [ ] **Step 2: Run it against live.** Expected: FAIL for at least one piece (the audit saw 5 of 26). If it passes on every piece, write that down in the commit message and stop the task there: the reopen difference didn't reproduce.
- [ ] **Step 3: Find the leftover state.** In the page, after the close, compare a fresh page with a closed-once page for: DOM order of `.pf-item`, inline `width`, `--jar`, `--minor-span`, `--card-span`, the `__pf*` expandos, Isotope's `colYs`, `cols` and `clusterScale`. The field that differs is the cause.
- [ ] **Step 4: Make closing put it back,** in the close path that owns it. Also round every number fed to the planners to whole pixels.
- [ ] **Step 5: Push to `main` and the session branch.** Expected: `test-gather.yml` on the preview shows every reopen `ok`, and `audit-gather.yml` passes.
- [ ] **Step 6: Commit** `fix(portfolio): a piece reopens exactly as it first opened` (one commit before the push).

---

### Task 4: The rings and a style per view

**Files:**
- Create: `src/scripts/portfolio/styles/index.ts`
- Modify: `src/pages/portfolio.astro` (`gather()`, the `foldNear` block near line 1790)
- Modify: `src/pages/portfolio.astro` `clearFamily()` (remove the ring mark)
- Test: `scripts/test-gather-styles.mjs` (created here, extended in Task 5)

**Interfaces:**
- Consumes: `Style` from `styles/types.ts`.
- Produces:
  ```ts
  // styles/index.ts
  export type ViewName = 'all' | 'merch';
  // A view's own style, or null: the view keeps today's placement in the masonry patch.
  export function styleFor(view: ViewName): Style | null;
  ```
  `styleFor('all')` returns `rowsStyle` once Task 5 exists; until then `null`. `styleFor('merch')` returns `null` this round, with a comment saying Merch's style is today's near/minor placement in `rows.ts`, moved behind this map unchanged, to be refined in its own round.
- Produces on the page: every piece of the opened piece's own shots (`nearAll`) gets `data-ring="1"`, the rest of the set `data-ring="2"`, in every view. Removed on close.

- [ ] **Step 1: Write the failing test** `scripts/test-gather-styles.mjs` (esbuild bundles `styles/index.ts`): `styleFor('merch') === null`; `typeof styleFor('all')` is `'function'` or `null` (tightened in Task 5).
- [ ] **Step 2: Run it.** Expected: FAIL (module not found).
- [ ] **Step 3: Write `styles/index.ts`; set and clear `data-ring` in `gather()` / `clearFamily()`.**
- [ ] **Step 4: Run** `node scripts/test-gather-styles.mjs`. Expected: PASS. Add it to `build-check.yml`.
- [ ] **Step 5: Commit** `feat(portfolio): the rings, and a style per view`.

---

### Task 5: The All view's rows style

**Files:**
- Create: `src/scripts/portfolio/styles/rows.ts`
- Modify: `src/scripts/portfolio/styles/index.ts` (`styleFor('all')` returns `rowsStyle`)
- Test: `scripts/test-gather-styles.mjs`

**Interfaces:**
- Consumes: `StyleInput`, `StyleOutput`, `Style` (Task 1); `measure`, `total`, `FLOOR` (Task 1).
- Produces: `export const rowsStyle: Style;`

Rules (spec section 2):
- Every placement inside `space`; nothing below `min(space.foot, viewportFoot)`.
- Rows run left from `space.x`, flush to `space.w` where the pieces allow; pieces keep their aspect; widths include `pad` the way `planBand`'s `apply()` computes them: `w = (h − 2·pad)·aspect + 2·pad`.
- Kind order merch, mark, other (as `gather()` sorts); ring 1 pieces first within their kind and never shorter than ring 2's tallest row.
- Row height from the floor (`FLOOR[kind] × colW`) up to `input.ceiling`. No other cap: a small project grows until the side is full.
- Candidates: for each kind, every way of breaking it into 1–5 rows (as `planBand`'s `ways()`), over three orders of each kind's ring 2 pieces: as given, aspect ascending, aspect descending (ties by `id`). The candidate with the lowest `total(measure(...))` wins; ties go to the earlier candidate. A last row under 60% of `space.w` scores `+0.5`.
- If no candidate fits every piece at the floor inside the side, drop pieces from the end of the order, one at a time, into `hidden`, until one fits. Ring 1 pieces are dropped last.

- [ ] **Step 1: Write the failing tests** in `scripts/test-gather-styles.mjs`, with `space = {x: 0, y: 200, w: 806, foot: 690}`, `colW = 100`, `pad = 4`, `viewportFoot = 900`, `ceiling = 400`:
  - `chateau`: pieces `[0.65, 1.4]` (other, ring 2) → `hidden` empty; `measure` shows `outsideSide === 0`; `emptyShare` below 0.25 (today's band leaves about 0.55).
  - `hug`: 11 pieces (4 merch, 3 mark, 4 other; aspects 0.8–1.3) → `worstFill >= 0.6`.
  - `one piece` (Review Focus 1): `[0.8]` → one placement at `x === 0, y === 200`, `h === 400` (the ceiling).
  - `no shape` (Review Focus 2): an aspect of `NaN` is treated as 1, every placement has finite numbers.
  - `short side` (Review Focus 3): `space.foot = 260` with 9 marks → every placement inside the side, `hidden.length > 0`, `hardFailures` empty.
  - `wide piece`: 28 DumpStat-like pieces in `space.foot = 330` → `hardFailures` empty; `hidden.length` reported.
  - `ring`: one ring 1 piece among ring 2 merch → its row is not shorter than any ring 2 row.
  - `same input, same output`: run twice, `JSON.stringify` equal.
  - `styleFor('all') === rowsStyle`.
- [ ] **Step 2: Run** `node scripts/test-gather-styles.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement `rowsStyle` in `styles/rows.ts`.** Lift `ways()` and the run-merging from `planBand` in `rows.ts`; don't import the DOM.
- [ ] **Step 4: Run** it. Expected: all `ok`.
- [ ] **Step 5: Commit** `feat(portfolio): the All view's rows style - the side, filled by ring`.

---

### Task 6: Seat the style in the grid

**Files:**
- Modify: `src/scripts/portfolio/rows.ts` (`planBand`, `planJustified`)
- Modify: `src/components/portfolio/PortfolioTile.astro` (an empty `<span class="pf-card__more"></span>` inside `.pf-card__go`, after the arrow)
- Modify: `src/pages/portfolio.astro` `clearFamily()` (clear held pieces and the count)
- Modify: `src/styles/parts/05-portfolio-grid.css` (`.pf-item.is-held {visibility: hidden; pointer-events: none}`; `.pf-card__more` spacing in 8px steps)
- Modify: `scripts/test-shared-gather.mjs` (new checks below)

**Interfaces:**
- Consumes: `styleFor`, `rowsStyle`, `measure`, `total`, `hardFailures`.
- Produces, inside `rows.ts`:
  ```ts
  // Today's planners as data, so they can be scored beside a style.
  const toOutput = (rows: {items: {el: HTMLElement; a: number}[]; h: number; x: number; top: number}[], pad: number): StyleOutput;
  // The input a style gets for this gather; null when the side is not one clean rectangle (planBand's own tests: tops within 8px, at least 2 columns).
  const styleInput = (els: HTMLElement[], m: any, pad: number): StyleInput | null;
  ```
  `planBand` returns its rows alongside `apply` (no change to what it lays). `styleInput` sets `ceiling = 0.5 × opened.h`, `seed` from the opened piece's project `href`, `ring` from `data-ring`, `kind` from `rowKind`, `aspect` from `aspectOf`.

- [ ] **Step 1: Write the failing browser checks** in `scripts/test-shared-gather.mjs`, All view at 1440 and 1920:
  - `nothing above or beneath the opened piece`: every `.is-sibling` tile's top ≥ the block's bottom − 1 and bottom ≤ the opened piece's foot + 1, and its left ≥ the side's left.
  - `held pieces counted`: the number of `.is-held` tiles equals the number in `.pf-card__more` (`+N`), or both are zero.
  - `closing brings held pieces back` (Review Focus 5): after closing, no `.is-held`, every tile visible, `.pf-card__more` empty.
- [ ] **Step 2: Run against live** (`node scripts/test-shared-gather.mjs https://rumeaudesign.co`). Expected: `nothing above or beneath` FAILS on at least one piece.
- [ ] **Step 3: In `planJustified`,** when `!getView()` and the grid `is-tidy` and `styleInput` returns an input: score `styleFor('all')(input)` and the old candidate (`planBand` if it returned rows, else `simulateRows`'s plan, via `toOutput`). Candidates with `hardFailures` are out; the lowest `total` wins; the old one wins ties. Seat the winner as `band.apply` does today (inline `width`, `--jar`, `out.set(el, {x, y})`, the band's `colYs` set to the foot). Held pieces: class `is-held`, `inert`, placed at the side's top-left so masonry has a spot; the count goes in `.pf-card__more` as `+N`. Phones and the Merch view keep today's path untouched.
- [ ] **Step 4: Push to `main` and the session branch.** Expected on the preview: `test-shared-gather.yml` passes with the new checks; `audit-gather.yml` passes (no opening worse; Chateau Seven's `emptyShare` well below baseline); `test-gather.yml` and `test-portfolio-filters.yml` still pass.
- [ ] **Step 5: Update `scripts/audit-gather-baseline.json`** with `--record` against the preview through the workflow's `workflow_dispatch`, or from here once the change is live. Its own commit: `test(portfolio): new gather baseline - the All view's rows style`.
- [ ] **Step 6: Commit** `feat(portfolio): the All view gathers by its own style` (before the push in Step 4).

---

### Task 7: The phone

**Files:**
- Modify: `src/scripts/portfolio/rows.ts` (`simulateRows`, and `planJustified`'s phone branch)
- Modify: `scripts/test-shared-gather.mjs` (phone section)

The phone keeps the shots hugging the piece and today's planner; this task adds the floor and the count.

- [ ] **Step 1: Write the failing check**, phone (390x844), DumpStat opened: `every row at least 64px tall` (rows of `.is-justified` tiles grouped by top), and `held pieces counted` as in Task 6, reading the `.pf-end__count`.
- [ ] **Step 2: Run against live.** Expected: the 64px check FAILS (the audit measured 30–53px wordmark rows).
- [ ] **Step 3: In `simulateRows`,** no row under `max(64, FLOOR[kind] × colW)` px on a phone (`window.innerWidth < 768`): fewer pieces to a row. Pieces that would push the set below `viewportFoot` are held (`is-held`, `inert`) and counted into `.pf-end__count` as `+N`.
- [ ] **Step 4: Push; check `test-shared-gather.yml` and `audit-gather.yml` on the preview.** Expected: pass.
- [ ] **Step 5: Commit** `feat(portfolio): phone gather rows stay legible - 64px floor, the rest counted`.

---

### Task 8: Caption and thumbnail edge

**Files:**
- Modify: `src/styles/parts/11-portfolio-labels.css` (the opened piece's credits)
- Modify: `src/styles/parts/21-tidy.css` (the block's thumbnail)
- Modify: `scripts/test-shared-gather.mjs`

- [ ] **Step 1: Write the failing checks** at 1440 and 390, on a DumpStat piece with three credit lines:
  - `credits clear the box`: the last credit line's bottom is at least 8px above the opened tile's bottom border.
  - `credits not cut off`: every credit element's `scrollWidth <= clientWidth + 1`.
  - `thumbnail on the rows' edge` (1440): the block thumbnail's left equals the first row's left within 1px.
- [ ] **Step 2: Run against live.** Expected: FAIL (audit: last line on the border; phone cut off "ITC Be…"; thumbnail at 8/12/18px).
- [ ] **Step 3: Fix in CSS:** one 8px step under the last line; line height so descenders don't touch the next line; credits wrap on a phone; the thumbnail aligned to the rows' left edge.
- [ ] **Step 4: Push; check on the preview.** Expected: pass; `audit-gather.yml` passes.
- [ ] **Step 5: Commit** `style(portfolio): credits breathe and wrap; the block's thumbnail on the rows' edge`.

---

### Task 9: Real pictures, docs, hand-off

**Files:**
- Modify: `HOW-IT-RUNS.md` (the gather: rings, a style per view, the scorecard, the audit gate)
- Modify: `DEAD.md` (the pocket rule: tried as a spike, dropped, why)
- Modify: `src/pages/portfolio.astro` THE SHARED GATHER notes (point to `styles/`)

- [ ] **Step 1: Run `screenshot-pages`** by hand with `real_images: true` against the preview, for an All-view gather of Chateau Seven, Hug a Mug, DumpStat (a "+N" case) and Adelante at 1440 and 390. Remember that its `paths` input splits on commas.
- [ ] **Step 2: Write the docs.**
- [ ] **Step 3: Commit** `docs: the gather's rings, styles and audit gate`, push to `main` and the session branch.
- [ ] **Step 4: Send Chris the screenshots and the audit's before/after summary.** "Live" is his call.

---

## Revision 2 (2026-12-02, after the mockups)

The spec's section 2 changed after Chris reviewed every option on the live page (see the spec). Tasks 1-4 stand (done). Task 5's rows style is replaced; Tasks 6-8 are re-cut as R1-R6 below. Verification: the site now builds in this container (Sanity is reachable), so each task runs its browser checks against a local `astro preview` of the build, then against the preview site once pushed.

**Interfaces added to `styles/types.ts`:**
- `Piece` gains optional `clear?: boolean`, `zone?: 'lead' | 'work' | 'marks'`, `group?: string`.
- `Placement` gains optional `fit?: 'cover' | 'contain'` (absent means today's behaviour: the box is the picture's own shape).

### R1: Desktop rows, option A (replaces `rowsStyle`)

**Files:** `src/scripts/portfolio/styles/rows.ts` (rewritten), `scripts/test-gather-styles.mjs`.
- Boxes bend per the spec's table; every row flush to `space.w`; rows sum to the side's height (`min(space.foot, viewportFoot) - space.y`); up to six rows; least distortion (crop weight 2, air 1) plus row-height evenness.
- Kind order: pieces sorted lead, work, marks (zone from the piece, else derived: ring 1 or merch is lead, mark is marks, else work); a row may not mix marks with others; lead rows never shorter than work rows (hard); marks in group order.
- Nothing fits at the floor: hold from the end of the order (ring 1 last), as before.
- Tests (replacing the old style's): Chateau-like 2 pieces fill (`emptyShare < 0.05`); Hug a Mug 11 fill (`worstFill > 0.95`); a mark is never `cover`; no `cover` box more than 25% off its picture's shape; Two Point Oh real input all shown, `emptyShare < 0.05`; marks contiguous rows in group order; ring 1 rows not shorter; deterministic; review-focus cases (one piece, NaN aspect, shallow side) kept.

### R2: Phone zones

**Files:** create `src/scripts/portfolio/styles/phone.ts` exporting `phoneStyle: Style`; tests in `scripts/test-gather-styles.mjs`.
- Input: `space.w` the grid's width, `space.y` under the block, `space.foot` unused (phone has no foot); `viewportFoot - space.y` is the budget (the caller passes `space.y + 0.55 * innerHeight`).
- Algorithm exactly as the spec's phone list (targets 110/80/54, shrink together by 0.92 until within budget, max per row 4/5/6, cap 1.1x target, never one alone, merges, single piece full width).
- Tests: DumpStat-like 26 pieces within budget, lead rows taller than work rows taller than marks rows, every row flush (`worstFill > 0.99`); Adelante-like 8 pieces; one piece full width; marks grouped.

### R3: Seat the styles in the grid

**Files:** `src/scripts/portfolio/rows.ts` (`planJustified`, a `styleInput` builder), `src/pages/portfolio.astro` (`clearFamily`), `src/styles/parts/05-portfolio-grid.css`, `scripts/test-shared-gather.mjs`.
- All view, desktop (`styleInput` non-null): candidates `styleFor('all')` vs today's (planBand / simulateRows via `toOutput`), scored, hard failures out, old wins ties. Phone (grid width < 768): `phoneStyle` vs today's simulateRows, same contest.
- Seating a placement with `fit`: tile `width`, the picture's box via inline `aspect-ratio` on `.pf-item__img` and `object-fit`; cleared in `clearFamily` with the other inline styles. Phone: columns after the set start at the set's end (the end button below the last row).
- Held pieces: `is-held` + `inert`, count in `.pf-card__more` (desktop) or `.pf-end__count` (phone); cleared on close.
- Browser checks (local preview, then preview site): nothing above/beneath the opened piece (desktop); every row flush within 2px; held count matches; closing restores everything (Review Focus 5); phone set within 0.6 x window height below the block.

### R4: The text under each piece

**Files:** `src/components/portfolio/PortfolioTile.astro`, a helper in `src/lib/tiles.ts` (`pieceLabel(title, projectTitle): {name: string; project: string | null}`), `scripts/test-merch-placement.mjs`-style unit test `scripts/test-piece-label.mjs`.
- "DumpStat - Reaper Tee" with project "DumpStat, a D&D Podcast" gives `{name: 'Reaper Tee', project: 'DumpStat, a D&D Podcast'}`; a title equal to the project gives `{name: project, project: null}`; an empty title gives today's text.

### R5: Sub-brand field

**Files:** `studio/schemaTypes/caseStudy.ts` (optional string `subBrand`, "Sub-brand", in the Piece group, with a one-line description), the portfolio query (fetch it), `PortfolioTile.astro` (`data-group`), `styleInput` (group from `data-group`, else the title guess). Studio deploys through its own workflow; nothing in Studio changes for documents that leave it empty.

### R6: Tidy-ups (was Task 8)

As Task 8 above.
