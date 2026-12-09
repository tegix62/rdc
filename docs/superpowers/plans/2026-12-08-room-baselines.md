# Room Baselines Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every line of text in every room, desktop and phone, sits on a half-unit baseline.

**Architecture:** Line heights in rooms are already whole baselines (body 1u = 2, headings 2.5u = 5, phone 1.5u = 3); what is off is where each block's first line falls. A small browser-only module measures each text block's first baseline with the same zero-height probe posts use (`src/lib/layout/postBaseline.ts`) and moves the block onto the nearest baseline with `translate`, which moves nothing else. `room.ts` runs it after every render, once the fonts load, and on resize. Compose and render are untouched, so the goldens stand; if the browser test shows spill, the estimate change is a ruling and the goldens are re-recorded on purpose.

**Tech Stack:** TypeScript (browser), CSS, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-room-decks-blocks-design.md` §0 "Whole baselines in every room (decided 8 Dec)".

## Global Constraints

- The baseline is half a lattice unit: `b = frame width / 62 / 2` on desktop, `/ 32 / 2` on the phone, measured from the top of the frame (`.fr`) or phone page (`.ph`).
- Text only: sketch tiles and their labels (`.cell, .pc, .slotm, .pmed`), buttons and the video link keep their places.
- No transparency, no new visual elements; the client sees the same page with its lines moved by under a quarter unit.
- Every room, not an option (Chris, 8 Dec).

## Review Focus

- A block moved down by up to a quarter unit must not spill out of its piece or overlap the next block (browser test's spill and overlap checks).
- Fonts that load late: lines measured before the fonts arrive are measured again after `document.fonts.ready`.
- A resize (rotation on a phone) changes the unit: measure again.
- Re-running the fit must not add up: each run clears its own `translate` first.
- Firefox and WebKit round font metrics differently: the test runs in all three in CI.

---

### Task 1: Snap room text to the baseline

**Files:**
- Create: `src/lib/rooms/deck/baseline.ts`
- Modify: `src/scripts/room/room.ts` (call after `root.innerHTML = h`)
- Modify: `src/styles/room.css` (`.fr .cap` margin `.8u` → `1u`, the one desktop measure off the half unit)
- Test: `scripts/test-rooms-baseline.mjs` (new; added to `.github/workflows/test-rooms-deck.yml` beside the browser test, all three engines)

**Interfaces:**
- Produces: `fitRoomBaselines(root: HTMLElement): void`: for each `.fr` and `.ph` under root, every element with its own text, not inline, not inside a tile, button or `a.vlink`: clear its `translate`, measure its first baseline with a probe, set `translate: 0 <d>px` where `d` moves it to the nearest baseline. `watchRoomBaselines(root: HTMLElement): void`: runs the fit now, after `document.fonts.ready`, and on resize of root.

- [ ] **Step 1: Write the failing test.** Open the rooms demo (as `test-rooms-deck-browser.mjs` does) at 1280×900 and 390×844 for Halfmoon Coffee; for every text block as defined above, every line's baseline (first baseline plus k line heights, k < lines) is within 0.6 px of a whole number of baselines below its frame's top. Also: running the fit twice gives the same positions.
- [ ] **Step 2: Run it:** `node scripts/build-rooms-demo.mjs && node scripts/test-rooms-baseline.mjs`. Expected: FAIL, lines off the baseline.
- [ ] **Step 3: Implement** `baseline.ts`, the call in `room.ts`, the `.cap` margin.
- [ ] **Step 4: Run it again.** Expected: PASS. Then `node scripts/test-rooms-deck-browser.mjs` (spill, overlap, phone width) and `node scripts/test-goldens.mjs`: both PASS.
- [ ] **Step 5: Commit** `feat(rooms): every line of room text on the baseline`.
