# Rooms Browse for big sketch sets, slice 4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give a big sketch set a readable client view: pages of 24 sketches (6 by 4 on a desktop page, 3 across on a phone), a number strip of ranges, Go to sketch, the existing tap-to-enlarge viewer with Pick, and a picks tray whose Send my picks emails Chris. It is a new choice in the Sets select ("Sets: browse"), never automatic.

**Architecture:** One new value, `inside: 'browse'`, in `DeckSettings` (`src/lib/rooms/deckData.ts`). The dealer (`src/lib/rooms/deck/compose.ts`) treats a browse set as pages of 24 tiles, each its own full page; `render.ts` draws them (`setHtml` on desktop, `phoneSet` on phone) with a range label and strip. Small client script additions in `src/scripts/room/room.ts` (Go to sketch, picks tray, Send my picks) and one new client route. The editor gets the option in both Sets selects and a hint when a large set is not browse. Small sets and every other mode are unchanged.

**Tech Stack:** TypeScript (pure deck code, node `--experimental-strip-types` tests), the Astro room page script, Playwright (Chromium).

**Spec:** `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (section 7, Browse). Mockups: `docs/superpowers/specs/rooms-ux-mockups/BrowseDesktop.dc.html`, `BrowseBig.dc.html`, `BrowsePhone.dc.html` (boards 23 to 25).

## Global Constraints

- Decided by Chris, 2026-12-17: Browse is an explicit choice per update ("Sets: browse"), NOT switched on automatically by size; 24 per page (a constant, `BROWSE_PAGE = 24`, easy to change); Send my picks is a real send (an email to Chris through `notify.ts`).
- Client room look rules (`src/styles/room.css` header): white, ink `#1a1a1a`, navy `#002885`, Inter Tight and Gothic A1, hard edges, no hairline rules between things, nothing translucent. Sketches stay the watermarked client copy; a client never receives an original.
- No dots in copy (no middle dot, ellipsis or arrow glyphs); all new client words go through the room's existing label mechanism (`LabelKey` in `deckData.ts`) so Chris can reword them.
- Every other `inside` mode, hand pages, locks and the existing goldens stay byte-identical: `scripts/test-rooms-deck-*.mjs`, `test-rooms-client.mjs`, `test-rooms-baseline.mjs` and `test-rooms-phone-rows.mjs` pass unchanged.
- Studio changes are phone and desktop (the Sets select) and follow the slice 1 to 3 constraints (copy file, plain elements on narrow); rebuild `public/rooms-admin/` after any Rooms tool change.
- Do not merge, deploy or open PRs unless Chris asks.

## Review Focus

- A browse set of exactly 24, 25, 48 and 49 sketches: the page count is 1, 2, 2, 3, the last page holds the remainder, numbers run 1 to N with none missing or repeated.
- A browse set of 0 or 1 sketch, and a mood-board set (`setSource: 'board'`): no crash; board sets are not browse unless the code says so deliberately.
- Retired numbers (a removed sketch's number is never reused): ranges label real numbers ("25 to 48") even when some numbers in the range are gone.
- Browse on a draft versus a sent update; picks made before the update was switched to browse are still marked.
- Go to sketch with a number that does not exist, 0, a negative, text, and a retired number: a calm message, no jump, no error.
- Send my picks with no picks, twice in a row, and by a preview person (the preview must not email Chris): the preview route is already read-only for notes, check the same for this.
- The phone and the desktop show the same sets of numbers per range.

---

### Task 1: The Browse setting and its pages in the dealer

**Files:**
- Modify: `src/lib/rooms/deckData.ts` (`DeckSettings.inside`, the allowed list at the `inside:` validation, `LabelKey` additions for the strip and Go to sketch words), `src/lib/rooms/deck/compose.ts`, `src/lib/rooms/deck/types.ts` (a `browse` fit mode if needed)
- Test: `scripts/test-rooms-deck-browse.mjs`

**Interfaces:**
- Produces: `BROWSE_PAGE = 24` exported from `src/lib/rooms/deck/browse.ts` (new file, pure): `browseRanges(numbers: number[]): {from: number; to: number; items: number[]}[]` (chunks of `BROWSE_PAGE` in ascending number order, each labelled by its first and last real number) and `rangeLabel(r): string` ("25 to 48"). `compose()` returns, for a browse set, one page per range, each page one `set` piece holding that range's tiles, never mixed with other pieces.

- [ ] **Step 1: Write the failing test** `scripts/test-rooms-deck-browse.mjs` (same fixtures as `test-rooms-deck-blocks.mjs`: `room()`, `upd()`, `sk(n)`; usage line `node --experimental-strip-types scripts/test-rooms-deck-browse.mjs`). Assertions: `browseRanges` of 24, 25, 48 and 49 sketches gives 1, 2, 2 and 3 ranges, the last holding the remainder, and every number once in ascending order; with retired numbers (items numbered 1 to 30 minus 5, 6, 7) the range labels use the real first and last numbers; `validateDeck` accepts `inside: 'browse'` and still refuses an unknown value; `compose()` with `settings.inside = 'browse'` and 200 sketches returns 9 set pages (the other pieces keep their own pages), each with at most 24 tiles and together all 200 numbers once; with `inside = 'dealt'` the same update returns exactly what it did before (compare against the saved output of the unchanged code path by running the existing `test-rooms-deck-compose.mjs`).
- [ ] **Step 2: Run it.** Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `browse.ts`, the `inside` value and validation, and the browse branch in `compose.ts` (the set block becomes `own`, split by `browseRanges`, each page a full-field region with a new fit mode `browse` of 6 columns by 4 rows). Do not touch the other modes' code paths.
- [ ] **Step 4: Run** the new test, then `test-rooms-deck-compose.mjs`, `test-rooms-deck-blocks.mjs`, `test-rooms-deckdata.mjs`, `test-rooms-deck-stress.mjs` and `node --experimental-strip-types scripts/stress-rooms-sets.mjs`. Expected: pass; the stress script's browse rows show 9 pages for 200.
- [ ] **Step 5: Commit** `rooms: Sets browse, pages of 24 in the dealer`.

### Task 2: Draw Browse pages, desktop and phone

**Files:**
- Modify: `src/lib/rooms/deck/render.ts` (`setHtml`, `phoneSet`), `src/lib/rooms/deck/phone.ts` (3 columns, pages of 24 for browse), `src/styles/room.css`
- Test: extend `scripts/test-rooms-deck-browse.mjs` and `scripts/test-rooms-deck-render.mjs` style checks

**Interfaces:**
- Consumes: Task 1 `browseRanges`, `rangeLabel`, the `browse` fit.
- Produces: markup contract the client script relies on: each browse page is `<section class="fr" data-browse data-from="25" data-to="48">` (desktop) or `<div class="pset browse" data-browse data-from="25" data-to="48">` (phone), tiles keep `data-tile` and `data-pick` exactly as other sets; a strip `<nav class="browse-strip" data-browse-strip>` of buttons `data-range-from="25"`.

- [ ] **Step 1: Extend the failing test** (pure, on `renderPages` and `renderPhone` output from the same fixtures): 200 sketches in browse mode render 9 `data-browse` pages on desktop and 9 on phone, each with `data-from`/`data-to` matching `browseRanges`, every sketch's `data-tile` exactly once in each rendering, the strip lists 9 `data-range-from` buttons, tiles are the watermarked client `src` (no original path), no string with a dot-like character in the added labels, and a desktop page has 6 columns by 4 rows of tiles (`data-cols="6"`). Expected: FAIL.
- [ ] **Step 2: Implement** the markup and styles (tiles at least 120px wide at a 1440px screen, 3 across on a phone, the range label as a page heading in Inter Tight, the strip as outlined range buttons with the current one in the gray plus navy outline style). Nothing translucent; no hairlines.
- [ ] **Step 3: Run** the extended test and `test-rooms-deck-render.mjs`, `test-rooms-client.mjs`, `test-rooms-baseline.mjs`, `test-rooms-phone-rows.mjs`, `test-rooms-deck-browser.mjs`. Expected: pass.
- [ ] **Step 4: Commit** `rooms: draw Browse pages on desktop and phone`.

### Task 3: Go to sketch, range strip and picks tray, with Send my picks

**Files:**
- Modify: `src/scripts/room/room.ts`, `src/lib/rooms/deck/render.ts` (tray markup), `src/lib/rooms/clientRoutes.ts` (route `picks/send`), `src/lib/rooms/notify.ts` (a `picks` event and subject), `src/lib/rooms/deckData.ts` (labels `sendPicks`, `yourPicks`, `goToSketch`)
- Test: `scripts/test-rooms-browse-client.mjs` (Playwright, the demo's client view)

**Interfaces:**
- Produces: `POST /api/rooms/<token>/picks/send` (client route list gains `'picks'` sub-route `send`; body none) responding `{sent: number[]}` and emailing Chris through `notifyChris` with a `RoomEvent` of type `picks` carrying the person's name and numbers; the preview person gets a 200 with `{sent: []}` and no email; an empty pick list answers 400 "Pick a sketch first".

- [ ] **Step 1: Write the failing test** (Playwright at 1440 and 390 against `dist-demo/rooms-demo.html`, client view of a room whose update uses 200 sketches in browse): the strip's range buttons scroll to or show that range; Go to sketch with 137 brings sketch 137 into view and marks it; with 0, 201, "abc" and a retired number shows a short message and moves nothing; tapping a tile opens the existing viewer, Next and Previous step through all 200 in order across range edges, Pick toggles and the tray lists the numbers; Send my picks posts once (a second press does nothing new while sending) and shows "Sent"; a preview person's send emails nobody (check the demo's mail log); no horizontal scroll at 390; no dot-like character in the tray and strip text. Expected: FAIL.
- [ ] **Step 2: Implement** the route, the event, the tray markup and the script behavior (reuse the existing `togglePick`, `openTile` and viewer; Go to sketch resolves a number to its page by `data-from`/`data-to`).
- [ ] **Step 3: Run** the new test, `test-rooms-client.mjs`, `test-rooms-notify.mjs`, `test-rooms-deck-browser.mjs`. Expected: pass.
- [ ] **Step 4: Commit** `rooms: Go to sketch and the picks tray with Send my picks`.

### Task 4: The editor offers Browse, and says when to use it

**Files:**
- Modify: `studio/tools/rooms/Composer.tsx` (desktop Sets select), `studio/tools/rooms/PhoneLayoutBar.tsx`, `studio/tools/rooms/ui/copy.ts`, a new small component `studio/tools/rooms/BrowseHint.tsx`
- Test: extend `scripts/test-rooms-phone-layout.mjs`, `scripts/test-rooms-composer.mjs`

**Interfaces:**
- Produces: `BrowseHint(props: {count: number; inside: string; onUse: () => void})` showing, when `count > 60` and `inside !== 'browse'`, "N sketches are hard to see on one page. Sets: browse shows them 24 to a page." with a "Use Browse" button; nothing otherwise.

- [ ] **Step 1: Write the failing tests**: the Sets select on desktop and phone has "Sets: browse"; choosing it saves `settings_json.inside = 'browse'`; with a draft holding 61 or more sketches (upload through the API with generated images, as `test-rooms-screen.mjs` does) and `inside: 'dealt'` the hint shows, pressing Use Browse saves browse and hides the hint; with 60 sketches or browse already set there is no hint; no dot-like character in the hint. Expected: FAIL.
- [ ] **Step 2: Implement** the option, the hint (Sets area of the preview toolbar on both devices) and the copy strings.
- [ ] **Step 3: Run** the extended tests plus `test-rooms-phone-ui.mjs`, `test-rooms-screen.mjs`. Expected: pass.
- [ ] **Step 4: Commit** `rooms: offer Sets browse, and suggest it for big sets`.

### Task 5: Rebuild, verify, record

**Files:**
- Modify: `public/rooms-admin/` (generated), `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md`

- [ ] **Step 1: Rebuild** `node scripts/build-rooms-admin.mjs`.
- [ ] **Step 2: Run the full set** (each exit 0): `scripts/test-rooms-deck-*.mjs`, `test-rooms-client.mjs`, `test-rooms-baseline.mjs`, `test-rooms-phone-rows.mjs`, `test-rooms-notify.mjs`, `test-rooms-ui.mjs`, `test-rooms-phone-ui.mjs`, `test-rooms-phone-layout.mjs`, `test-rooms-phone-room.mjs`, `test-rooms-browse-client.mjs`, `test-rooms-composer.mjs`, `test-rooms-screen.mjs`, `test-rooms-admin.mjs`, `test-rooms-demo.mjs`, `test-rooms-access.mjs`, `test-production-check.mjs`.
- [ ] **Step 3: Screenshots** at 1440 and 390 of a 200-sketch browse room, compared with boards 23 to 25.
- [ ] **Step 4: Update the spec** section 7 (Browse built on the branch, an explicit Sets choice, 24 per page, Send my picks real, unverified on iOS Safari; the editor's range selection and Move to still to do). Commit and push; do not merge or deploy.
