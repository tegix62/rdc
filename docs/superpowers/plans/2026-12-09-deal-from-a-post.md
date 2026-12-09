# Deal from a post Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Deal for this post" control in the post Layout view that deals candidate grids from the post's real counts and text length, keeps pinned and locked boxes on a re-deal, and says when the post's counts have changed.

**Architecture:** Pure code in `src/lib/layout/` (`postInventory` reads the body; `dealForPost` calls the existing `deal()` and checks each candidate with the page's own `postCells`). Studio glue in `studio/lib/postDeal.ts`; UI in `studio/components/PostLayoutView.tsx`. The dealer is not changed: candidates are chance, filtered only by two hard failures (a picture or text left below the grid).

**Tech Stack:** TypeScript, React, Sanity Studio 6, Playwright (Chromium locally), esbuild for bundling tests (`src/lib/layout` uses extensionless imports, so tests bundle as `test-post-layout-view.mjs` does).

**Spec:** `docs/superpowers/specs/2026-12-09-deal-from-a-post-design.md` (approved 2026-12-09; "Calls I made" 1–7 are binding).

## Global Constraints

- Studio look: square edges, 1px rules, no transparency, an opaque 1px edge for selection, no subtext on controls.
- A layout holds boxes, pins and ids only: no text, no asset references (`serializeLayout` refuses them).
- One placement function: the page's `postCells`. Never a second estimate.
- `deal()` is not changed. `loose` is 0.
- The word constant is `WORDS_PER_BOX = 140`, in one place, to be tuned later; the fit test is one function (`postFits`) so a later stage can make candidates always fit.

## Review Focus

1. A post with no text, no pictures, or an empty body: Deal for this post does not crash and deals what exists (zero-count kinds are zero). Pinned in Task 1 and Task 2.
2. A re-deal moves held boxes (pinned or locked): they keep position, size and kind, pins carry over, and a pin whose body item is gone is dropped. Pinned in Task 2.
3. A layout with mirror or flip set is baked before holding its boxes, so held boxes do not jump. Pinned in Task 3.
4. A candidate never reaches the post until Use this; Deal again changes nothing saved; "Use this" confirms only when it would drop a pin. Pinned in Task 3.
5. A post whose pictures outnumber what the lattice can hold within the row cap: candidates are shown tagged "doesn't fit", not hidden and not an error. Pinned in Task 2.

---

### Task 1: Read the post: `postInventory`

**Files:**
- Create: `src/lib/layout/postInventory.ts`
- Test: `scripts/test-post-deal.mjs` (new; bundles `src/lib/layout/*` with esbuild into `node_modules/.cache/post-deal/core.mjs`, as `test-post-layout-view.mjs` does)

**Interfaces:**
- Consumes: `postPieces` semantics from `postFlow.ts` (a `boxBreak` ends a text piece; `image`/`embed` and other non-text items each take a media box).
- Produces: `export const WORDS_PER_BOX = 140`; `export function postInventory(body: unknown): {inventory: Inventory; amount: TextAmount; words: number}` with `inventory.head = 0` and `sketches = 0` (post layouts skip head boxes: the title is the head).

- [ ] **Step 1: Write the failing tests** in `scripts/test-post-deal.mjs` (checker like the other layout tests; fixtures `blk(key, text, style)`, `img(key)`, `emb(key)` as in `test-post-layout-view.mjs`):
  - `an empty body is all zeros` → `postInventory([])` and `postInventory(null)` give `{head:0,text:0,image:0,video:0,sketches:0}`, words 0.
  - `pictures and embeds are counted by kind` → 3 images + 1 embed + 1 `{_type:'gridSection'}` ⇒ `image:4` (the other block takes a picture box), `video:1`.
  - `text boxes follow words` → 100 words ⇒ `text:1`; 300 words ⇒ `text:2`; 900 words ⇒ `text:4` (cap 4 from the estimate).
  - `a boxBreak makes another text box even for few words` → two `block`s separated by `boxBreak`, 20 words each ⇒ `text:2`.
  - `amount follows words per box` → 60 words in one box ⇒ `little`; 140 ⇒ `some`; 300 words in two boxes ⇒ `some`; 600 words in two boxes ⇒ `lots`. (Thresholds on words per box: `<90` little, `<200` some, else lots.)
- [ ] **Step 2: Run** `node scripts/test-post-deal.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `postInventory`. Words are whitespace-separated tokens of block `children[].text`. `text` boxes = `max(number of text pieces, clamp(round(words / WORDS_PER_BOX), 1, 4))` capped at 6, and 0 when words is 0.
- [ ] **Step 4: Run.** Expected: all passed.
- [ ] **Step 5: Commit** `feat(layout): read a post's counts for dealing`.

### Task 2: Deal for a post: `dealForPost`, the fit test, `forPost`

**Files:**
- Create: `src/lib/layout/dealForPost.ts`
- Modify: `src/lib/layout/types.ts` (`Layout.forPost?: Inventory`: the counts the layout was dealt for), `src/lib/layout/spec.ts` (`parseLayout` accepts `forPost` only as five finite non-negative integers; refuses anything else)
- Test: `scripts/test-post-deal.mjs` (additions), `scripts/test-layout-schema.mjs` (a `forPost` round-trip and a bad one refused)

**Interfaces:**
- Consumes: `postInventory` (Task 1); `deal`, `Measure`, `Lattice`, `postCells`, `parsePostLayout`.
- Produces:
  - `export function postFits(layout: Layout, body: unknown): boolean`: true when `postCells(layout, body).rest` is empty.
  - `export type Candidate = {layout: Layout; seed: number; fits: boolean}`.
  - `export function dealForPost(input: {body: unknown; lattice: Lattice; measure: Measure; baseSeed: number; count?: number; fixed?: Box[]; pins?: Record<string, string>; headerFloor?: number; tries?: number}): Candidate[]` — `count` defaults 4, `tries` 12 per slot. For each slot, seeds `baseSeed + slot*tries + t` are dealt until one fits; if none fits the last is returned with `fits:false`. Each layout has `forPost` = the counts used, `pins` = the given pins whose box id is among `fixed` boxes and whose key is still a body `_key`, and the inventory passed to `deal` is the post's counts (held boxes count against it inside `deal`).

- [ ] **Step 1: Write the failing tests** (after Task 1's, same file; a stub `measure` like `test-post-layout-view.mjs`'s; real `LATTICES.post`):
  - `a plain post deals four candidates and most fit` → a body of 3 paragraphs + 2 images: 4 candidates; `forPost` equals `postInventory(body).inventory`; at least 3 `fits`.
  - `over 50 seeds the pictures and text all land` → for baseSeed 1..50 the first candidate's `postCells(...).rest` is empty whenever `fits` is true, and `fits` is true in ≥ 45 of 50.
  - `an empty body deals nothing and does not throw` and `a text-only post deals no picture boxes`.
  - `held boxes stay`: deal once, then `dealForPost` with `fixed` = the first layout's boxes `[0]` (a picture box with an id) and `pins` `{k: id}`: every candidate still has a box deep-equal to that one, `pins` still maps `k` to the same id.
  - `a pin whose body item is gone is dropped` → pins `{gone: id}` with a body lacking `_key:'gone'` ⇒ `pins` absent or `{}`.
  - `more pictures than fit is tagged, not hidden` → 40 images ⇒ 4 candidates returned, none throws, `fits` false allowed.
  - In `test-layout-schema.mjs`: `parseLayout` keeps `forPost`; `{forPost: {head:-1,...}}` and `{forPost: 'x'}` are refused.
- [ ] **Step 2: Run** both. Expected: FAIL.
- [ ] **Step 3: Implement** as above. Fit test is the only filter; do not rank.
- [ ] **Step 4: Run** `test-post-deal.mjs`, `test-layout-schema.mjs`, `test-layout-core.mjs`. Expected: all passed.
- [ ] **Step 5: Commit** `feat(layout): deal candidate grids for a post`.

### Task 3: The control in the Layout view

**Files:**
- Create: `studio/lib/postDeal.ts`
- Modify: `studio/components/PostLayoutView.tsx` (the control, the candidate strip, the counts line, the changed note)
- Test: `scripts/test-post-layout-view.mjs` (additions)

**Interfaces:**
- Consumes: `dealForPost`, `postInventory`, `Candidate` (Task 2); `bakeView`, `ensureIds`, `needsConfirm`, `pinsKeepTaking` from `studio/lib/postLayoutOps.ts`; `measureFromDom`, `typeStyles`, `layoutLattice`; the view's `save`, `layout`, `body`.
- Produces: `studio/lib/postDeal.ts`:
  - `export function dealCandidates(layout: Layout | null, body: unknown, lattice: Lattice, measure: Measure, baseSeed: number): Candidate[]` — held boxes are the existing layout's (after `bakeView`) boxes that carry a pin or `locked`; `pins` from the layout; `headerFloor` = `layout.headerUnits`; the lattice is passed in (the layout's own, or `LATTICES.post`).
  - `export function countsChanged(layout: Layout | null, body: unknown): string | null` — null when the layout has no `forPost` or the counts match; else the sentence, e.g. `The post now has 7 pictures; this layout was dealt for 6.` (names the first kind that differs: pictures, videos, or text boxes).
  - `export function countsLine(body: unknown): string` — e.g. `6 pictures, 480 words`.
- UI: with no layout, the existing picker line plus a **Deal for this post** button; with a layout, the button beside the picker in Boxes mode. Clicking shows 4 thumbnails (the view's `Wireframe`, small) in a strip with the counts line; a thumbnail click previews it in the grid (not saved); **Use this** saves it (`ensureIds`, then `save`) and asks `window.confirm('This post\'s layout has been arranged. Replace it? Pins are dropped.')` only when `needsConfirm(...)` is true and `pinsKeepTaking` is false; **Deal again** draws 4 from a new base seed. Candidates tagged `fits:false` show "doesn't fit". When `countsChanged` is non-null the note shows with **Re-deal for the new counts** (same as Deal for this post, held boxes kept). Nothing is saved until Use this.

- [ ] **Step 1: Write the failing tests** (Studio stub as in the existing file; add a post body with 3 images and 3 paragraphs and a layout with `forPost` set):
  - unit (Node, via the bundle): `dealCandidates` holds pinned boxes; `countsChanged` is null for a layout without `forPost`, null when equal, and names pictures when one image is added; `countsLine` reads `3 pictures, N words`.
  - browser: `Deal for this post` shows 4 candidates and writes nothing (no `patch`); clicking one previews it (`data-grid` changes); `Use this` writes one `layoutSpec` that parses, has `forPost`, and every box has an id; with a pinned picture, a re-deal keeps that box's position; adding an image to the draft shows the changed note, and `Re-deal for the new counts` produces a layout whose `forPost.image` is 4; a post with a mirrored layout is baked (held box x equals the seen x).
- [ ] **Step 2: Run** `node scripts/test-post-layout-view.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** `postDeal.ts` then the UI. Keep the new JSX to one component (`DealPanel`) in the same file as the view or `studio/components/DealPanel.tsx`.
- [ ] **Step 4: Run** the new tests, then `test-post-layout-view.mjs` whole, `test-layouts-tool.mjs`, `test-post-baseline.mjs`, `test-layout-browser.mjs`. Expected: all passed.
- [ ] **Step 5: Commit** `feat(studio): deal for this post in the Layout view`.

### Task 4: Wiring

**Files:**
- Modify: `.github/workflows/test-layout.yml` (paths for the new sources and tests; `node scripts/test-post-deal.mjs` in the node job)

- [ ] **Step 1:** Add `scripts/test-post-deal.mjs`, `studio/lib/postDeal.ts` to `on.push.paths` and the run step. **Step 2:** Run every layout suite listed in the workflow locally (Chromium); Expected: all passed. **Step 3:** Commit `ci(layout): deal for a post in the layout checks`.

---

## Self-review

- Spec coverage: counts from the post (Task 1), candidates and fit test (Task 2), control, Use this, held boxes, changed note (Task 3), always-fit later (single `postFits`, Global Constraints), 140 constant (Task 1).
- Deviation recorded from the spec's call 2 ("no change to the `Layout` type"): the plan adds one optional `forPost` field, because without a marker a layout from the picker could not be told apart from one dealt here and would show the note constantly. Ledger it as a ruling.
- Spec said `head` 1; post layouts skip head boxes (the title is the head), so `head` is 0. Ledger it as a ruling.
