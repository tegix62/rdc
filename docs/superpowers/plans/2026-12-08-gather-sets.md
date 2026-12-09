# Gather sets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Inside a set" gains a fourth choice, **gather**: the page builder's gather rows (full width, each sketch at its own shape, never cropped) fill a room's sketch sets on desktop and phone.

**Architecture:** The gather's at-rest row maker moves out of `src/lib/gather.ts` into `src/lib/gatherRows.ts`, a file with no runtime imports, so Node can run it beside the deck; the gather imports it back unchanged. The deck adds a `gather` set mode: on desktop a fit function picks how many sketches fill a region and where they go; on the phone each row is a flex row of the gather's partition.

**Tech Stack:** TypeScript (Node-run deck, Vite site), Playwright stress test.

**Spec:** `docs/superpowers/specs/2026-12-08-room-decks-blocks-design.md` §0a. Background: deck spec §3 (sets), §4 (phone), §5 (settings).

## Global Constraints

- New choice, not a replacement: `dealt` never picks gather; every golden in `scripts/fixtures/goldens/` stays identical.
- Sketches are never cropped: each placed sketch's box has the sketch's own proportions.
- The gather's own behaviour (page builder, portfolio) does not change: its tests stay green.

## Review Focus

1. A set of one sketch, or of sketches with extreme shapes (10:1, 1:10), still fits its region without overflowing it. Task 2 test.
2. More sketches than a region holds: the rest continue on the next page, none lost or repeated. Task 2 test.
3. A region where even one row would overflow (very short region, very tall sketch): the fit refuses and the dealer tries another region, as the other modes do. Task 2 test.
4. Stored layouts with `inside: 'gather'` validate through `deckData` (a room saved with the new choice loads). Task 2 test.
5. The phone rows never scroll sideways. Task 2, stress test.

---

### Task 1: The gather's rows in their own file

**Files:** Create `src/lib/gatherRows.ts`; modify `src/lib/gather.ts`; test `scripts/test-gather.mjs` (add one check).

**Interfaces:**
- Produces: `gatherRows(pieces: {id: string; aspect: number; kind?: string; clear?: boolean}[], x0: number, y0: number, w: number, target: number, pad: number): GatherBox[]` and `type GatherBox` (moved; `gather.ts` re-exports `GatherBox`).

- [ ] Step 1: Failing check in `scripts/test-gather.mjs`: importing `../src/lib/gatherRows.ts` directly in Node gives a function whose rows for three pieces of aspect 1, 2, 1 across width 400 at target 100 are flush (each row's widths sum to 400).
- [ ] Step 2: Run, expect FAIL (no such file).
- [ ] Step 3: Move `restRows` and `aspectOf` into `gatherRows.ts` unchanged, exported as `gatherRows`; `gather.ts` imports it.
- [ ] Step 4: Run every `scripts/test-gather*.mjs` and `test-shared-gather.mjs` plus `node scripts/test-goldens.mjs`; expect all PASS.
- [ ] Step 5: Commit "refactor(gather): the at-rest rows in their own file".

### Task 2: The gather set mode in the deck

**Files:** Modify `src/lib/rooms/deckData.ts` (`inside` union and allowed list), `src/lib/rooms/deck/types.ts` (`Fit.mode` gains `'gather'`, `Fit.spots?`), `compose.ts` (`setFit`), `render.ts` (`setHtml`, `phoneSet`), `phone.ts` (block variant 2 = gather), `src/styles/room.css` (phone gather rows); tests `scripts/test-rooms-deck-compose.mjs`, `test-rooms-deck-render.mjs`, `test-rooms-deckdata.mjs`, `test-rooms-deck-stress.mjs`.

**Interfaces:**
- Consumes: `gatherRows` from Task 1.
- Produces: `gatherFit(tiles: {ratio: number}[], w: number, h: number, gap: number): {take: number; spots: Spot[]} | null` in `src/lib/rooms/deck/gatherSet.ts`.

- [ ] Step 1: Failing tests.
  - `gatherFit`: for 20 sketches of the fixture shapes in 38 × 18 units, `take ≥ 1`, every spot inside the region, no two spots overlap, every spot's `w/h` within 1% of its sketch's ratio, and the rows (spots grouped by `y`) reach within 0.5 units of both edges.
  - A 10:1 and a 1:10 sketch alone each fit inside 18 × 8; `gatherFit([{ratio: 0.1}], 18, 0.5, 0.8)` is `null`.
  - `compose` with `inside: 'gather'` and 40 sketches: every set piece has `fit.mode === 'gather'`, the `from`/`take` ranges cover sketches 0–39 once each in order.
  - `validateDeck({...DEFAULT_DECK, inside: 'gather'})` accepts it.
  - `renderPhone` with `inside: 'gather'` has `class="pset gather"` and one `.grow` row per gather row.
  - Goldens identical.
- [ ] Step 2: Run, expect FAIL.
- [ ] Step 3: Implement. `gatherFit`: for `k` from all sketches down to 1, lay the first `k` with `gatherRows` at width `w` (pad `gap/2`), trying targets from `h` down to `h/6` in eight steps; take the largest `k` whose height fits `h`, preferring the target that fills most of `h`. Return `null` when no `k` fits. A last region (`take === left`) must fill at least 55% of `h`, as other set modes; otherwise `null` unless `left ≤ 4`. Spots are boxes minus the pad. `setFit` calls it for mode `gather`; `setHtml` draws spots as `pc` tiles (contained, no crop). Phone: variant 2 renders `<div class="pset gather">` with one `<div class="grow">` per row of `gatherRows(tiles, 0, 0, 28, 9, 0.5)`, each tile `flex: <ratio>` and `aspect-ratio: <ratio>`.
- [ ] Step 4: Run the deck suites, `test-goldens.mjs`, and the stress test with a gather case added (three engines: no sketch cropped, no overlap, phone no sideways scroll).
- [ ] Step 5: Commit "feat(rooms): gather as a way to fill a sketch set".
