# One layout engine, phase 2a: shared sets, formats, steering and the control strip

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The deck features that the Layouts tool lacks (set fillers, formats, "Try another" steering) live in `src/lib/layout/` and are used by both tools, and the Layouts tool and the Rooms Composer share one control strip, with every room and layout drawn exactly as before.

**Architecture:** Move pure code first (sets, formats, steering) behind unchanged public names so the 152 deck and 120 layout goldens stay byte-identical, then give the blog's `Box`/`Layout` optional fields that use the moved code, then extract the Layouts tool's labelled rows into one component the Composer toolbar also uses. The two dealers are **not** merged here (plan 2b).

**Tech Stack:** TypeScript (deck files run directly by Node with explicit `.ts` import extensions; `src/lib/layout` files are extensionless and bundled by esbuild in tests), React with @sanity/ui for Studio, Playwright for browser checks.

**Spec:** `docs/superpowers/specs/2026-12-10-one-layout-engine-design.md` steps 1–3 and "The tool". Background: `docs/superpowers/specs/2026-12-08-room-decks-blocks-design.md` §0 (phase 1, the shared foundation).

## Scope note

The spec's six steps are too large for one plan. This plan is steps 1, 2, 3 and the tool strip. **Plan 2b** (written after this one ships) covers step 4 (blocks and phone order), step 5 (dealers merged, with the `legacy` decision from what the goldens show) and step 6 (the blog-post pilot of the page-builder Layout block). Nothing in 2a changes what a client room or a published post shows.

## Global Constraints

- Goldens first and last: `node scripts/test-goldens.mjs` must say all 152 deck and 120 layout cases identical after **every** task. A diff is a bug in the move; never re-record goldens in this plan.
- The two dealers and their random number generators stay as they are (`rng` in `src/lib/rooms/deck/grid.ts`, `mulberry32` in `src/lib/layout/rng.ts`).
- Public names the deck exports today keep working (`gatherFit`, `gatherLeadFit`, `cluster`, `FORMATS`, `setFormat`, `stretchY`, `FormatName`): re-export, do not rename them in place. Stored data keeps its names: `Page.format === 'standard'`, `Fit.mode`, `inside: 'gatherL'|'gatherR'`.
- Saved blog layouts are asset-free (`assertNoAssetRefs`); old saved layouts (`v: 1` without the new fields) must still `parseLayout` and render identically.
- Studio UI: hard edges, 1px boxes, compact, labelled rows of small buttons; format buttons read "16:9" and "3:2".
- Explicit `.ts` extensions in files the deck imports; shared files moved into `src/lib/layout/` that the deck imports must also use explicit `.ts` extensions inside them.
- No model identifiers in commits; trailers `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VbHYcoZSWUh6SP8zj79q6C`.
- Develop on `claude/brave-cori-ij0id0`; no PR; no deploy.

## Review Focus

1. A saved layout from before this plan (no `set`, no `format`) loads and draws identically. Task 2.
2. A sketches box with fewer tiles than a set needs, or zero tiles, draws the plain grid, not nothing or a crash. Task 2.
3. A set mode the box cannot fit (gather returns null) falls back to the grid. Task 2.
4. "Try another" on a page with only one possible look stops after its tries and reports "no other", not an endless loop. Task 4.
5. The Studio and site builds both bundle the moved files (the deck imports them with `.ts`, Studio with none). Task 1 runs `npm run build` and the Studio build.

---

### Task 1: Move the set fillers into `src/lib/layout/` with one entry point

**Files:**
- Move: `src/lib/rooms/deck/cluster.ts` → `src/lib/layout/cluster.ts`; `src/lib/rooms/deck/gatherSet.ts` → `src/lib/layout/gatherSet.ts` (fix its `gatherRows` import to `../gatherRows.ts`)
- Create: `src/lib/layout/sets.ts`; `src/lib/rooms/deck/cluster.ts` and `gatherSet.ts` become one-line `export * from '../../layout/…ts'` shims
- Test: `scripts/test-layout-sets.mjs` (new); add it to `.github/workflows/build-check.yml` after the goldens step

**Interfaces:**
- Produces in `src/lib/layout/sets.ts`:
  - `export type SetMode = 'grid' | 'cluster' | 'gather' | 'gatherL' | 'gatherR'`
  - `export type SetSpot = {i: number; x: number; y: number; w: number; h: number}`
  - `export function fillSet(mode: Exclude<SetMode, 'grid'>, tiles: {ratio: number}[], w: number, h: number, gap: number, strict?: boolean): {take: number; spots: SetSpot[]} | null` — `cluster` returns all tiles placed (`take = tiles.length`), `gather` → `gatherFit`, `gatherL`/`gatherR` → `gatherLeadFit(…, 'left'|'right', strict)`.
  - `export const SET_MODES: {id: SetMode; label: string}[]` in menu order: Grid, Cluster, Gather, Gather left, Gather right.
- Consumes: `gatherFit`, `gatherLeadFit`, `cluster` as they are today.

- [ ] **Step 1: Prove the baseline.** Run `node scripts/test-goldens.mjs`. Expected: `ok  deck: all 152 cases identical` and `ok  layouts: all 120 cases identical` (the counts are what the files hold today; use the printed counts as the baseline).
- [ ] **Step 2: Write the failing test** `scripts/test-layout-sets.mjs` (esbuild-bundle `src/lib/layout/sets.ts`, same pattern as `scripts/test-layout-core.mjs`): `fillSet('cluster', t, 40, 20, 1)` places every one of 6 tiles inside 40×20 with no overlap; `fillSet('gather', …)` equals `gatherFit(…)` for the same inputs; `fillSet('gatherL', …)` equals `gatherLeadFit(…, 'left', true)`; `fillSet('gatherR', …)` equals the `'right'` call; `SET_MODES.map(m => m.id)` is exactly the five modes in order.
- [ ] **Step 3: Run it and watch it fail** (`node scripts/test-layout-sets.mjs`). Expected: build error, `sets.ts` missing.
- [ ] **Step 4: Move and implement.** `git mv` the two files, fix the imports, leave the shims, write `sets.ts` as the signature above (a switch over `mode`; no new geometry).
- [ ] **Step 5: Verify.** Run `node scripts/test-layout-sets.mjs` (all ok), `node scripts/test-goldens.mjs` (counts unchanged), `bash .superpowers/sdd/2026-12-09-rooms-one-update-screen/unit.sh` (`unit: all passed`), `npm run build` and the Studio build (`cd studio && npm run build`; the existing command CI uses). Expected: all succeed.
- [ ] **Step 6: Commit** `refactor(layout): set fillers (cluster, gather, gather lead) live in the shared layout code`.

---

### Task 2: A sketches box in a blog layout can be a set

**Files:**
- Modify: `src/lib/layout/types.ts` (`Box.set?: SetMode`), `src/lib/layout/spec.ts` (validate), `src/lib/layout/render.ts` (the `'sketches'` case)
- Test: `scripts/test-layout-sets.mjs` (extend), `scripts/test-layout-schema.mjs` (if it lists box fields, add `set`)

**Interfaces:**
- Consumes: `fillSet`, `SetMode` (Task 1).
- Produces: `Box.set?: SetMode` (absent = the existing grid drawing, unchanged). `renderBox` for a sketches box with `set` other than `'grid'` calls `fillSet(set, tiles, b.w, b.h, 1)` with `tiles = Array.from({length: b.tiles ?? 0}, () => ({ratio: 4 / 3}))` (use the ratio convention `gatherFit` documents) and draws each spot as the same bordered grey cell the grid uses; if `fillSet` returns null or `tiles === 0`, it draws the plain grid.

- [ ] **Step 1: Write failing tests** in `test-layout-sets.mjs`: (a) a layout JSON with no `set` anywhere parses and renders the same HTML as before (compare against a stored string built from a v1 fixture that predates the field: render once on the untouched code path first and paste the hash into the test); (b) `parseLayout` accepts `set: 'gatherL'` and rejects `set: 'wall'` with "a box has a bad set"; (c) a sketches box 30×16 with 7 tiles and `set: 'cluster'` renders 7 cells, all inside the box; (d) the same box with `set: 'gather'` and 0 tiles renders without error; (e) a box where `fillSet` returns null (1 unit wide) renders the grid cells.
- [ ] **Step 2: Run, watch them fail** (`node scripts/test-layout-sets.mjs`). Expected: (b)–(e) fail; (a) passes already (it is the guard).
- [ ] **Step 3: Implement** the three edits above.
- [ ] **Step 4: Verify.** `node scripts/test-layout-sets.mjs`, `node scripts/test-layout-core.mjs`, `node scripts/test-layout-schema.mjs`, `node scripts/test-goldens.mjs` (layout goldens unchanged: none of them sets `set`). Expected: all pass.
- [ ] **Step 5: Commit** `feat(layout): a sketches box can be a cluster or a gather`.

---

### Task 3: Formats live in the shared code

**Files:**
- Create: `src/lib/layout/formats.ts`
- Modify: `src/lib/rooms/deck/grid.ts` (`FORMATS` and the `FormatName` type come from the shared file; `setFormat`, `stretchY` and the module-level `ROWS/RH/FIELD/FRAME_H/FORMAT` stay in `grid.ts` because other deck files read them as live bindings), `src/lib/layout/types.ts` (`Layout.format?: ScreenFormat`), `src/lib/layout/spec.ts`
- Test: `scripts/test-layout-sets.mjs` is for sets; use new `scripts/test-layout-formats.mjs`; keep `scripts/test-rooms-deck-format.mjs` as is (must still pass)

**Interfaces:**
- Produces in `formats.ts`:
  - `export type ScreenFormat = '16:9' | '3:2'`
  - `export const SCREEN_FORMATS: Record<ScreenFormat, {rh: number; frameH: number; label: string}>` — `'16:9': {rh: 8, frameH: 35}`, `'3:2': {rh: 10, frameH: 41}`, width 62 for both
  - `export const toDeckFormat = (f: ScreenFormat): 'wide' | 'standard'` and `export const fromDeckFormat = (f: 'wide' | 'standard'): ScreenFormat`
  - `export const FRAME_W = 62`
- `Layout.format?: ScreenFormat`: the screen shape a layout is drawn for; absent means free-height (today's behaviour). `parseLayout` rejects any other value ("layout has a bad format").
- `grid.ts` keeps `FORMATS` exported with its old `wide`/`standard` keys, built from `SCREEN_FORMATS` through `toDeckFormat`.

- [ ] **Step 1: Write failing tests** `scripts/test-layout-formats.mjs`: `SCREEN_FORMATS['16:9']` is `{rh: 8, frameH: 35}` and `'3:2'` is `{rh: 10, frameH: 41}`; `fromDeckFormat(toDeckFormat(f)) === f` for both; `parseLayout` accepts `format: '3:2'`, rejects `'4:3'`; a layout with no `format` round-trips unchanged; the deck's `FORMATS.wide` equals `SCREEN_FORMATS['16:9']` on `rh` and `frameH`.
- [ ] **Step 2: Run, watch them fail** (`node scripts/test-layout-formats.mjs`). Expected: `formats.ts` missing.
- [ ] **Step 3: Implement** `formats.ts`, the `Layout.format` field with its validation, and the `grid.ts` change.
- [ ] **Step 4: Verify.** `node scripts/test-layout-formats.mjs`, `node scripts/test-rooms-deck-format.mjs`, `node scripts/test-goldens.mjs`, `bash …/unit.sh`. Expected: all pass, goldens identical.
- [ ] **Step 5: Commit** `refactor(layout): the 16:9 and 3:2 formats live in the shared layout code`.

---

### Task 4: "Try another" is one shared function

**Files:**
- Create: `src/lib/layout/tryAnother.ts`
- Modify: `studio/tools/rooms/Composer.tsx` (its `tryAnother` at ~line 391 calls the shared function), `studio/tools/LayoutsTool.tsx` (its Deal button uses it too, comparing rendered HTML)
- Test: `scripts/test-layout-formats.mjs` is for formats; add `scripts/test-layout-try.mjs`; `scripts/test-rooms-composer.mjs` and `scripts/test-rooms-hand.mjs` must still pass

**Interfaces:**
- Produces: `export function tryAnother<T>(opts: {next: () => T; looks: (t: T) => string; was: string; tries?: number}): {value: T; changed: boolean}` — calls `next()` up to `tries` (default 12) times, returns the first value whose `looks()` differs from `was` with `changed: true`; if none differs, returns the last value with `changed: false`.
- Consumes: nothing from earlier tasks.

- [ ] **Step 1: Write failing tests** `scripts/test-layout-try.mjs`: a `next` that yields `a, a, b` with `was='a'` returns `b`, `changed` true, after 3 calls; a `next` that always yields `a` with `was='a'` stops after exactly `tries` calls (default 12; pass `tries: 3` and assert 3) and returns `changed: false`; `tries: 0` returns `changed: false` without calling `next`.
- [ ] **Step 2: Run, watch them fail** (`node scripts/test-layout-try.mjs`). Expected: module missing.
- [ ] **Step 3: Implement** `tryAnother.ts`; in `Composer.tsx` replace the inline retry loop with it (`next` deals a new seed, `looks` is the existing style-attribute comparison, `was` is the current looks); `LayoutsTool.tsx`'s Deal keeps its current behaviour except that a deal producing the same HTML is retried.
- [ ] **Step 4: Verify.** `node scripts/test-layout-try.mjs`, then (browser, ~9 min, `timeout ≤ 595000`) `bash .superpowers/sdd/2026-12-09-rooms-one-update-screen/browser.sh` for `test-rooms-composer.mjs` and `test-rooms-hand.mjs`, `node scripts/test-goldens.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** `refactor(layout): Try another is one shared function`.

---

### Task 5: One control strip for both tools

**Files:**
- Create: `studio/tools/ControlStrip.tsx` (the labelled-row components extracted from `LayoutsTool.tsx`)
- Modify: `studio/tools/LayoutsTool.tsx` (uses `ControlStrip`; adds the **Sets** row (`SET_MODES`) acting on the selected sketches box, and the **Format** row (`SCREEN_FORMATS` plus a "Free" button that clears `Layout.format`)), `studio/tools/rooms/Composer.tsx` (its toolbar buttons "16:9", "3:2", "Phone" and the Sets menu render through the same components)
- Test: `scripts/test-layouts-tool.mjs` (extend), `scripts/test-rooms-composer.mjs` (must still pass)

**Interfaces:**
- Consumes: `SET_MODES`/`SetMode` (Task 1), `SCREEN_FORMATS`/`ScreenFormat` (Task 3), `tryAnother` (Task 4).
- Produces: `ControlStrip.tsx` exports `Row({label, children})`, `Choice<T>({value, options: {id: T; label: string}[], onChange})` (a row of small buttons, the selected one with the 1px box and thick bottom edge), and `Stepper({label, value, min, max, onChange})`. Props only; no Sanity client access.

- [ ] **Step 1: Write failing tests** in `test-layouts-tool.mjs`: the tool shows a **Format** row with buttons "16:9", "3:2", "Free" and a **Sets** row with the five labels from `SET_MODES`; with a sketches box selected, clicking "Cluster" sets that box's `set` to `'cluster'` in the working layout; clicking "3:2" sets `layout.format` to `'3:2'` and the canvas height follows the 62×41 shape; with no sketches box selected the Sets row is disabled.
- [ ] **Step 2: Run, watch them fail.** Expected: no Format row.
- [ ] **Step 3: Implement.** Extract the row components without changing how the existing rows look (compare a screenshot before and after of the Pieces / Lattice / Loose / Deal rows); add the two rows; switch the Composer toolbar to `Choice`.
- [ ] **Step 4: Verify.** Build the Studio; run `scripts/test-layouts-tool.mjs`, then `browser.sh`; open the Layouts tool and the Composer in Playwright and look at screenshots of both strips (rows aligned, 1px boxes, nothing overlapping). Expected: tests pass and the strips match.
- [ ] **Step 5: Commit** `feat(studio): one control strip for the Layouts tool and the room Composer`.

---

## What 2a leaves for 2b

Blocks and phone order as shared code; merging `compose.ts` into the shared dealer (with the legacy decision recorded from the goldens); the blog-post pilot of the page-builder Layout block, including how a post's flowing layout uses `Layout.format` and the sets.
