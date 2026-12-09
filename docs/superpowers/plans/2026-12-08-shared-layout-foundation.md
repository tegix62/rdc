# Shared layout foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The room deck takes its lattices and its box format from the Layouts tool's foundation (`src/lib/layout/`), with every dealt room page and every dealt layout drawn exactly as before, and the Mobile lattice shown as Gerstner.

**Architecture:** Record what both engines draw today as committed golden files and a test that compares against them. Then derive the deck's column table from the shared `Lattice` objects instead of its own literal, add a pure view of a dealt deck page as layout `Box`es (what hand-made pages will edit with `edit.ts`), and rename Mobile's display name. The two dealers and their random number generators are not touched.

**Tech Stack:** TypeScript run directly by Node (deck) and bundled with esbuild (layout tests), Playwright for the existing browser checks, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-08-room-decks-blocks-design.md` §0 and §9 (step 3·0). Background: `docs/superpowers/specs/2026-12-08-room-decks-design.md` §3 (the deck frame) and `docs/superpowers/specs/2026-12-06-layout-tool-design.md` (lattices, edit rules).

## Global Constraints

- The two dealers stay separate, each with its own random number generator (`rng` in `src/lib/rooms/deck/grid.ts`, `mulberry32` in `src/lib/layout/rng.ts`); neither changes.
- "After the move they must come out identical": every golden recorded in Task 1 matches byte for byte after every later task.
- Each tool keeps its own controls; no Studio UI changes beyond the Gerstner name.
- Gerstner: renamed "wherever Chris sees it; its stored id stays `mobile` so kept layouts still load."
- The baseline step is **not** in this plan (spec: separate, opt-in, before / after pages for Chris).
- No model identifiers in commits or repo text; commit trailer as in the session's attribution reminder.
- Deck files import with explicit `.ts` extensions (Node runs them directly); `src/lib/layout/` files keep their extensionless style.

## Review Focus

1. A lattice the deck cannot deal yet (Gerstner's several layers, a custom lattice) passed to the deck should fail with a plain message, not deal garbage. Test in Task 2.
2. A lattice whose narrow track is not the first must not be grouped as a hanging margin. Test in Task 2.
3. A published room (stored seeds) must re-render identically. Covered by the deck goldens in Task 1, which use stored-layout fixtures as well as fresh seeds.
4. Kept layouts saved with `latticeId: 'mobile'` must still load and show "Gerstner". Test in Task 4.
5. The client page, the Studio build and the deck browser tests must still build with the deck importing from `src/lib/layout/`. Verified in Task 2 by `npm run build` and the Studio build.

---

### Task 1: Goldens for both engines

**Files:**
- Create: `scripts/record-goldens.mjs`, `scripts/test-goldens.mjs`, `scripts/fixtures/goldens/deck.json`, `scripts/fixtures/goldens/layouts.json`
- Modify: `.github/workflows/build-check.yml` (run `node scripts/test-goldens.mjs` after the deck steer test)

**Interfaces:**
- Produces: `goldens()` in `scripts/record-goldens.mjs` returning `{deck: Record<string, string>, layouts: Record<string, string>}`; each value a JSON string of one case's output. `record-goldens.mjs` run directly writes the two files; `test-goldens.mjs` imports `goldens()` and compares.

- [ ] **Step 1: Write `goldens()`**

Bundle with esbuild (as `scripts/test-layout-core.mjs` does) so the extensionless layout imports and the `.ts` deck imports both load. Cases:
- **deck:** for lattice `six` and `rail`, each inside-a-set mode (`dealt`, `grid`, `cluster`), media `off` and `2`, and seeds 1–12: `compose(update, room, settings, layout)` pages and `renderPages(pages, ctx)` HTML, using `deckRoom`, `update1`, `update2`, `sketches(40)` and `deckCtx` from `scripts/lib/deck-fixtures.mjs`; plus `composeRoom` and `renderPhone(phoneOrder(...))` for the two-update room; plus three cases with a stored `layout` (`{seed: 77, pages: {'2:1': 5}, locks: ['2:1'], phoneSeed: 9}`). Key each case by its parameters, e.g. `deck:six:dealt:off:7`.
- **layouts:** `deal()` for every id in `BUILT_IN`, seeds 1–12, `loose` 0 and 0.6, with the `measure` stub and inventory copied from `scripts/test-layout-core.mjs`; plus `dealWall` once per lattice. Key e.g. `layouts:rail:0.6:3`.

- [ ] **Step 2: Record from the current code and commit the goldens**

Run: `node scripts/record-goldens.mjs`
Expected: writes both files; prints the case counts (deck ≥ 150, layouts ≥ 120).

- [ ] **Step 3: Write `test-goldens.mjs`**

One check per file: every key present in both, every value identical; on a mismatch print the first differing key and the first 200 characters around the first difference. Uses `checker()` from `scripts/lib/fake-d1.mjs`.

- [ ] **Step 4: Prove it can fail**

Temporarily change `rng`'s first shift in `src/lib/rooms/deck/grid.ts` from 13 to 12, run `node scripts/test-goldens.mjs`, expect FAIL naming a `deck:` key; revert, expect PASS. Do the same with `mulberry32`'s constant for a `layouts:` key.

- [ ] **Step 5: Commit**

```bash
git add scripts/record-goldens.mjs scripts/test-goldens.mjs scripts/fixtures/goldens .github/workflows/build-check.yml
git commit -m "test(layout): record what the deck and the Layouts tool draw today"
```

### Task 2: The deck reads its lattices from the shared foundation

**Files:**
- Modify: `src/lib/rooms/deck/grid.ts` (replace the `LATTICES` literal), `src/lib/rooms/deck/types.ts` (only if `Region` needs the hang width)
- Test: `scripts/test-rooms-deck-compose.mjs` (new section "shared lattices")

**Interfaces:**
- Consumes: `LATTICES` (`Record<string, Lattice>`) and `layerEdges` from `src/lib/layout/lattices.ts`.
- Produces: `deckLattice(l: Lattice): {cols: {s: number; w: number}[]; groups: number[][]}` exported from `grid.ts`; `LATTICES` in `grid.ts` becomes `{six: deckLattice(SHARED.six), rail: deckLattice(SHARED.rail)}` with the same shape and `LatticeName` as before.

- [ ] **Step 1: Write the failing tests**

```js
check('Six from the shared lattice', JSON.stringify(deckLattice(SHARED.six)) === JSON.stringify({cols: [0,10,20,30,40,50].map((s) => ({s, w: 8})), groups: [[0],[1],[2],[3],[4],[5]]}))
check('Rail from the shared lattice', JSON.stringify(deckLattice(SHARED.rail)) === JSON.stringify({cols: [[0,4],[6,12],[20,8],[30,8],[40,8],[50,8]].map(([s, w]) => ({s, w})), groups: [[0,1],[2],[3],[4],[5]]}))
check('a lattice of several layers is refused plainly', throws(() => deckLattice(SHARED.mobile), /not a room lattice yet/))
check('a narrow track that is not first is not a hanging margin', JSON.stringify(deckLattice(railLike([8, 8, 4, 12, 8, 8])).groups) === JSON.stringify([[0],[1],[2],[3],[4],[5]]))
```

`railLike(widths)` builds a one-layer track lattice with `trackLayer(widths, 2)`; `throws(fn, re)` is a two-line helper in the test.

- [ ] **Step 2: Run to see them fail**

Run: `node scripts/test-rooms-deck-compose.mjs`
Expected: FAIL, `deckLattice` is not exported.

- [ ] **Step 3: Implement `deckLattice`**

Columns from the lattice's single layer via `layerEdges` (`s = start`, `w = end - start`). A lattice with more than one layer or with `squareUnits` set throws `Error('<name> is not a room lattice yet')`. Groups: one per column, except that the **first** track, when narrower than half the widest track, joins the second (Rail's hanging margin). `bodyX` / `bodyW` take the hang from the second column's start instead of the literal 6; `Region.rail` keeps its name and meaning.

- [ ] **Step 4: Run the deck suites and the goldens**

Run: `node scripts/test-rooms-deck-compose.mjs && node scripts/test-rooms-deck-render.mjs && node scripts/test-rooms-deck-steer.mjs && node scripts/test-goldens.mjs`
Expected: all PASS; goldens identical.

- [ ] **Step 5: Builds**

Run: `npm run build` and `(cd studio && npx sanity build --yes)`
Expected: both succeed.

- [ ] **Step 6: Commit**

```bash
git add src/lib/rooms/deck/grid.ts src/lib/rooms/deck/types.ts scripts/test-rooms-deck-compose.mjs
git commit -m "refactor(rooms): the deck takes Six and Rail from the shared lattices"
```

### Task 3: A dealt page as layout boxes

**Files:**
- Create: `src/lib/rooms/deck/boxes.ts`
- Test: `scripts/test-rooms-deck-boxes.mjs` (esbuild-bundled, because it calls `edit.ts`); add it to `build-check.yml`

**Interfaces:**
- Consumes: `Page`, `Placed` from `deck/types.ts`; `Box`, `Layout` from `src/lib/layout/types.ts`; `moveBox` from `src/lib/layout/edit.ts`.
- Produces: `pageBoxes(page: Page): Box[]` and `boxesLayout(page: Page, lattice: LatticeName): Layout` (a `Layout` with `latticeId` set, `boxes = pageBoxes(page)`, `headerUnits: 0`, `heightUnits: 28`), for hand-made pages in step 3b.

- [ ] **Step 1: Write the failing tests**

```js
// a dealt Six page with words, a set and a quote
const boxes = pageBoxes(page)
check('one box per placed piece', boxes.length === page.lay.length)
check('kinds map: set → sketches, video → video, the rest → text', boxes.map((b) => b.kind).join() === page.lay.map((l) => ({set: 'sketches', video: 'video'})[l.kind] ?? 'text').join())
check('boxes sit in field units (x from 0 at the left margin, y from 0 at the field top)', boxes.every((b, i) => b.x === page.lay[i].R.x - 2 && b.y === page.lay[i].R.y - 5 && b.w === page.lay[i].R.w && b.h === page.lay[i].R.h))
const moved = moveBox(boxesLayout(page, 'six'), SHARED.six, 0, 7, 0, {free: false})
check('edit.ts moves a deck box and snaps it to a Six column', [0,10,20,30,40,50].includes(moved.boxes[0].x))
```

- [ ] **Step 2: Run to see them fail**

Run: `node scripts/test-rooms-deck-boxes.mjs`
Expected: FAIL, `boxes.ts` does not exist.

- [ ] **Step 3: Implement `pageBoxes` and `boxesLayout`**

`layer: 0`, `cols` = number of lattice columns the region spans, `tiles` = the set's tile count for a `set` piece. Cover pages return `[]` (the cover is one frame-wide piece). No change to `compose` or `render`.

- [ ] **Step 4: Run the test and the goldens**

Run: `node scripts/test-rooms-deck-boxes.mjs && node scripts/test-goldens.mjs`
Expected: PASS; goldens identical.

- [ ] **Step 5: Commit**

```bash
git add src/lib/rooms/deck/boxes.ts scripts/test-rooms-deck-boxes.mjs .github/workflows/build-check.yml
git commit -m "feat(rooms): read a dealt page as layout boxes"
```

### Task 4: Mobile is shown as Gerstner

**Files:**
- Modify: `src/lib/layout/lattices.ts` (`name: 'Gerstner'`), `studio/schemaTypes/layout.ts` (list title `Gerstner`, value `mobile`), code comments that say "Mobile" in `src/lib/layout/deal.ts`, `edit.ts`, `render.ts`
- Test: `scripts/test-layout-core.mjs`, `scripts/test-layout-schema.mjs`

- [ ] **Step 1: Write the failing tests**

```js
check('the squares lattice is called Gerstner', L.LATTICES.mobile.name === 'Gerstner' && L.LATTICES.mobile.id === 'mobile')
// test-layout-schema.mjs
check('the layout schema offers Gerstner and stores mobile', latticeField.options.list.some((o) => o.title === 'Gerstner' && o.value === 'mobile'))
```

- [ ] **Step 2: Run to see them fail**

Run: `node scripts/test-layout-core.mjs; node scripts/test-layout-schema.mjs`
Expected: FAIL on the two new checks.

- [ ] **Step 3: Rename**

Change the two display names and the comments. Stored ids, `BUILT_IN`, `layoutsModel.ts` defaults and saved documents keep `mobile`. The layout-tool spec gets one line under its lattice list: "Mobile is shown as Gerstner since 8 Dec (id unchanged)."

- [ ] **Step 4: Run the layout suites, the Layouts tool test and the goldens**

Run: `node scripts/test-layout-core.mjs && node scripts/test-layout-schema.mjs && node scripts/test-layouts-tool.mjs && node scripts/test-goldens.mjs`
Expected: all PASS; goldens identical (names are not part of dealt output).

- [ ] **Step 5: Commit**

```bash
git add src/lib/layout studio/schemaTypes/layout.ts scripts/test-layout-core.mjs scripts/test-layout-schema.mjs docs/superpowers/specs/2026-12-06-layout-tool-design.md
git commit -m "feat(layout): show the Mobile lattice as Gerstner"
```
