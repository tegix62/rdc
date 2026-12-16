# Rooms phone shell, slice 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On phone widths only, replace the Rooms tool's busy block list, top tabs and flat room list with the redesigned phone screens (grouped Home, one-open-at-a-time block rows, a bottom Edit/Preview + Send bar), built on shared tokens, parts and a single copy file. Desktop must not change in this slice.

**Architecture:** New `studio/tools/rooms/ui/` holds pure tokens, a pure button-state function, one copy file, and small React parts. A new `PhoneBlockList` renders instead of `BlockList` when `useNarrow()` is true (the desktop `BlockList` and every existing selector stay untouched). `Composer` and `RoomsTool` switch on `narrow` only. All narrow UI uses plain HTML elements, never Sanity UI text fields (iOS Safari paint bug).

**Tech Stack:** React 19, @sanity/ui ^4 (layout only), styled-components not needed, TypeScript, Playwright (Chromium) against `dist-demo/rooms-demo.html`, node `--experimental-strip-types` for pure tests.

**Spec:** `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (sections 3, 4, 10). Mockup sources: `docs/superpowers/specs/rooms-ux-mockups/` (Main, RoomEdit, States).

## Global Constraints

- Colors only: ink `#1a1a1a`, navy `#002885`, navy dark `#001c5e`, light gray `#f4f4f4`, white, alert `#a31515` (overdue, errors, second tap of a removal only).
- Two typefaces only: `'Inter Tight'` (headings, labels, tags, buttons) and `'Gothic A1'` (body, fields), each with `system-ui, sans-serif` fallback. Icons are drawn SVG, never glyph characters (no arrows, chevrons, checks, bullets as text).
- Square corners (border-radius 0, except sketch tiles, which are not in this slice). No hairline rules between things, no transparency (no `opacity`, no `rgba`, no translucent overlays), no gray text.
- NO DOTS in any copy: no middle dot, no ellipsis character, no three periods, no truncation with `text-overflow: ellipsis`. Text wraps.
- Phone side margins 12px; touch targets at least 44px high; text fields 16px.
- Narrow path only: `useNarrow()` / `isNarrow()` from `studio/tools/rooms/narrow.ts` (700px). Desktop DOM, selectors and tests unchanged.
- Never use Sanity UI `TextInput`/`TextArea` on the narrow path (use `RoomsTextInput` / `RoomsTextArea`).
- Every user-visible string in new code comes from `ui/copy.ts`.
- After changing any Rooms tool file: `node scripts/build-rooms-admin.mjs` and commit `public/rooms-admin/`.
- Do not merge, deploy or open PRs unless Chris asks.

## Review Focus

- A room whose update has only the cover block: the phone list shows the cover row and "+ Add a block" still works.
- A 400-character "Your words" summary on a 360px screen: the row wraps, the page does not scroll sideways, nothing is clipped with dots.
- Two rooms with the same company name on Home: both rows render (unique keys) in the same order as the desktop list (newest first).
- Rotating a phone past 700px while a block row is open: no crash, desktop `BlockList` takes over, nothing stays half-open.
- Armed "Tap again to remove" on one row, then the user taps another row or waits 4 seconds: the armed state clears, so a later accidental tap never deletes.
- Copy lint: no string in `COPY` contains a dot-like character.

---

### Task 1: Tokens, button states and the copy file

**Files:**
- Create: `studio/tools/rooms/ui/tokens.ts`, `studio/tools/rooms/ui/states.ts`, `studio/tools/rooms/ui/copy.ts`
- Test: `scripts/test-rooms-ui.mjs`

**Interfaces:**
- Produces: `COLOR: {ink, navy, navyDark, gray, white, alert}` (hex strings, values from Global Constraints); `FONT: {head: string; body: string}`; `type Variant = 'primary' | 'secondary' | 'quiet'`; `type BtnState = 'rest' | 'pressed' | 'focus' | 'disabled' | 'busy' | 'done' | 'confirm'`; `buttonStyle(variant: Variant, state: BtnState): React.CSSProperties`; `COPY` (nested object of strings: `home`, `room`, `blocks`, `bar`, `common`).

- [ ] **Step 1: Write the failing test** `scripts/test-rooms-ui.mjs` (header comment with usage `node --experimental-strip-types scripts/test-rooms-ui.mjs`). Assertions, using `checker()` from `./lib/fake-d1.mjs`:
  - `COLOR` equals the six hex values exactly.
  - For every variant x state, `JSON.stringify(buttonStyle(v, s))` contains neither `opacity` nor `rgba`, and `borderRadius` is `0`.
  - `buttonStyle('primary','rest').background === COLOR.navy`; `('primary','pressed').background === COLOR.navyDark`; `('secondary','pressed').background === COLOR.ink`.
  - `buttonStyle(v,'disabled')`: `background === COLOR.gray`, `border === '1px dashed ' + COLOR.ink` for every variant except `quiet`.
  - `buttonStyle('secondary','confirm').background === COLOR.alert`.
  - Walk every string in `COPY` recursively: none matches `/[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./` (dots, bullets, ellipsis, arrow and check glyphs).
- [ ] **Step 2: Run it** `node --experimental-strip-types scripts/test-rooms-ui.mjs`. Expected: FAIL (modules not found).
- [ ] **Step 3: Implement** the three modules. `buttonStyle` is pure; heights: 48 for `primary`/`secondary`, 40 for `quiet`; `busy` keeps the label (the bar is drawn by the part, not here). `COPY` seeds the strings used by Tasks 3 to 5 from today's wording and the mockups: home group titles ("Active", "Pitches", "Closed", "Settings & templates", "New room"), block row strings ("Starts a new page", "Move up", "Move down", "Wording", "Remove", "Tap again to remove", "Add a block"), bar strings ("Edit", "Preview", "Send to client", "Send changes"), common ("Loading", "No rooms yet", "Rooms").
- [ ] **Step 4: Run it.** Expected: all checks pass, exit 0.
- [ ] **Step 5: Commit** `git add studio/tools/rooms/ui scripts/test-rooms-ui.mjs && git commit -m "rooms: tokens, button states and copy file for the phone shell"` (with the trailers from the session's commit rules).

### Task 2: Parts (Icon, RButton, RTag)

**Files:**
- Create: `studio/tools/rooms/ui/Icon.tsx`, `studio/tools/rooms/ui/RButton.tsx`, `studio/tools/rooms/ui/RTag.tsx`

**Interfaces:**
- Consumes: Task 1 `COLOR`, `FONT`, `buttonStyle`, `Variant`, `BtnState`.
- Produces: `Icon({name: 'chevron-right' | 'chevron-up' | 'up' | 'down' | 'back' | 'check', size?: number}): JSX.Element` (inline SVG, `aria-hidden`); `RButton(props: {variant?: Variant; busy?: boolean; disabledReason?: string; confirm?: boolean; onClick?: () => void; children: ReactNode} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'children'>)` (plain `<button>`; when `disabledReason` is set it is disabled and renders the reason as a sibling line of text under it; `busy` draws a 4px bar at the bottom edge and keeps the label); `RTag({kind: 'needs' | 'waiting' | 'plain' | 'done' | 'alert', children})` (solid ink / 1px ink outline / plain text / navy with check icon / solid alert).

- [ ] **Step 1: Write** the three files to the signatures above, plain elements only, styles from `buttonStyle` and `COLOR`, `data-rbutton`, `data-rtag` attributes for tests.
- [ ] **Step 2: Typecheck** `cd studio && npx tsc --noEmit -p . 2>&1 | grep -v react-dom`. Expected: no new errors (the pre-existing `react-dom` types errors are the baseline).
- [ ] **Step 3: Commit** `git commit -m "rooms: Icon, RButton and RTag parts"`.

### Task 3: Phone block list

**Files:**
- Create: `studio/tools/rooms/PhoneBlockList.tsx`
- Modify: `studio/tools/rooms/blocksUi.ts` (add pure `moveBlock`), `studio/tools/rooms/BlockList.tsx` (use `moveBlock`), `studio/tools/rooms/Composer.tsx` (render `PhoneBlockList` when `narrow`)
- Test: `scripts/test-rooms-phone-ui.mjs`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces: `moveBlock(blocks: BlockSpec[], id: string, to: number): BlockSpec[]` in `blocksUi.ts` (returns the same array when nothing moves; the cover stays first; extracted unchanged from `BlockList.move`, so desktop behavior is identical); `PhoneBlockList(props: Props)` where `Props` is the exact `Props` type of `BlockList` (same names: `blocks, open, onOpen, info, onChange, onAdd, onRemove, inline, onSelect, body, hidden`).

- [ ] **Step 1: Write the failing test** `scripts/test-rooms-phone-ui.mjs` (Playwright, same demo boot pattern as `test-rooms-screen.mjs`, viewport 390x844, `isMobile`, usage line `node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-ui.mjs`). Open Halfmoon Coffee, a draft update. Assertions:
  - `[data-phone-blocks] [data-block]` count equals the visible blocks; each row has `data-block-id` and `data-type` (same attributes as desktop).
  - Initially no row has `[data-row-open]`; tapping the "Sketches" row opens exactly one; tapping "Your words" closes Sketches and opens only that one.
  - An open row shows its `inline` editor (the words text area is present) and buttons named "Starts a new page", "Move up", "Move down", "Wording", "Remove"; a closed row shows none of them.
  - Tapping "Move down" on the open "Your words" row changes the order of `data-block-id` values to match `moveBlock`'s result.
  - "Remove": first tap renames the button "Tap again to remove" and does not delete; opening another row (or 4.5 seconds) reverts it; two quick taps delete the block.
  - `document.documentElement.scrollWidth <= innerWidth` at 390 and again at 360 with a 400-character words summary set via the API (Review Focus 2).
  - No element in `[data-phone-blocks]` has computed `text-overflow: ellipsis`, `opacity` below 1, or a `border-radius` above 0.
  - Desktop guard: a second page at 1500x1000 finds `[data-composer] [data-bar]` (the old list) and no `[data-phone-blocks]`.
  - Resize the phone page to 1500 wide while a row is open: no page error, `[data-bar]` appears (Review Focus 4).
- [ ] **Step 2: Run it** (after `node scripts/build-rooms-demo.mjs`). Expected: FAIL (no `data-phone-blocks`).
- [ ] **Step 3: Implement** `moveBlock` and switch `BlockList` to it; run `scripts/test-rooms-blocks.mjs`, `scripts/test-rooms-composer.mjs` and `scripts/test-rooms-screen.mjs` (each as `node scripts/<name>`) unchanged and green (desktop proof).
- [ ] **Step 4: Implement `PhoneBlockList`**: one `open` row id local to the component (not the wording `open` prop, which stays for the Wording panel); collapsed row = `Icon chevron-right`, name from `BLOCK_NAME`, summary text that wraps; open row = `Icon chevron-up`, `inline(b)` content, a "Starts a new page" toggle (plain checkbox 24px with the label), `RButton secondary` up/down with `Icon up`/`down`, "Wording" opening `body(b)` inline, and a Remove `RButton` with `confirm` after the first tap (clears on timeout, on another row opening, and on unmount). "Add a block" is a navy-text link opening the existing `PopMenu` item list. Empty blocks keep today's `empty` rule via `hidden`. Rows are `#f4f4f4` blocks with 6px gaps and 1px ink border only on the open one (spec board 3).
- [ ] **Step 5: Wire** `Composer.tsx`: `narrow ? <PhoneBlockList .../> : <BlockList .../>` with the same props.
- [ ] **Step 6: Run** `node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-ui.mjs`, then `test-rooms-composer.mjs`, `test-rooms-screen.mjs`, `test-rooms-blocks.mjs`. Expected: all pass.
- [ ] **Step 7: Commit** `git commit -m "rooms: phone block list, one row open at a time"`.

### Task 4: Phone bottom bar (Edit | Preview and Send)

**Files:**
- Modify: `studio/tools/rooms/Composer.tsx` (narrow branch only)
- Test: extend `scripts/test-rooms-phone-ui.mjs`

**Interfaces:**
- Consumes: Tasks 1 to 3. Produces: a `data-phone-bar` element, sticky to the bottom of the page, holding the existing `[data-pane-tabs]` segment (Edit | Preview) and the Send action; the top sticky tab strip is removed on narrow.

- [ ] **Step 1: Extend the test**: at 390, `[data-phone-bar]` exists, its bounding box bottom equals `innerHeight` after scrolling to the top and to the bottom of the page; both panes show the Send action inside it; clicking `[data-pane-tabs] button:has-text("Preview")` still switches panes (existing selector preserved); no `[data-pane-tabs]` is positioned at the top; `scrollWidth <= innerWidth` in both panes. Run: expect FAIL.
- [ ] **Step 2: Implement** by moving the segment into a new bar rendered once at the end of the narrow `data-composer` column, merged with the existing `data-send` footer content (status line moves above the bar's buttons). Keep the whole-page scroll (no inner scroller) so the sticky bar sticks to the window; do not mount the hidden pane.
- [ ] **Step 3: Run** the new test plus `test-rooms-composer.mjs` and `test-rooms-screen.mjs`. Expected: pass.
- [ ] **Step 4: Commit** `git commit -m "rooms: phone bottom bar with Edit/Preview and Send"`.

### Task 5: Phone Home, grouped

**Files:**
- Create: `studio/tools/rooms/homeGroups.ts`
- Modify: `studio/tools/RoomsTool.tsx` (the narrow list branch only)
- Test: extend `scripts/test-rooms-phone-ui.mjs` and `scripts/test-rooms-ui.mjs`

**Interfaces:**
- Consumes: Tasks 1 and 2; room rows `{id, slug, company, status}` already loaded by `loadRooms`. Produces: pure `groupRooms(rooms: Room[]): {title: string; rooms: Room[]}[]` exported from the new file `studio/tools/rooms/homeGroups.ts` (groups in the order active, pitch, closed; titles from `COPY`; empty groups omitted; within a group the original order is kept, which is newest first).

- [ ] **Step 1: Write the failing tests.** Pure (in `scripts/test-rooms-ui.mjs`): `groupRooms` omits empty groups, orders Active then Pitches then Closed, keeps input order inside a group, and keeps two rooms with the same company name as two entries. Browser (in `test-rooms-phone-ui.mjs`, 390x844): group headings appear in order with the demo's rooms; the "New room" button is navy and at least 52px tall; tapping a row opens the room and the `data-back-bar` appears; at 1500 the old 220px list is unchanged (`Settings & templates` row present in the same place).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `groupRooms` and the narrow branch: title, `RButton primary` "New room", group headings (Inter Tight 15px, weight 600), `#f4f4f4` rows with `RTag` for status (active uses `plain`, pitch `waiting`, closed `plain`), "Settings & templates" as a navy text row. Plain elements only.
- [ ] **Step 4: Run** all of: `node --experimental-strip-types scripts/test-rooms-ui.mjs`, `node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-ui.mjs`. Expected: pass.
- [ ] **Step 5: Commit** `git commit -m "rooms: phone home grouped by status"`.

### Task 6: Rebuild, full verification, record

**Files:**
- Modify: `public/rooms-admin/` (generated), `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (status), `scripts/test-rooms-admin.mjs` only if it asserts the old bundle hash

- [ ] **Step 1: Rebuild** `node scripts/build-rooms-admin.mjs`; confirm `public/rooms-admin/index.html` references a new `app.js?v=` hash.
- [ ] **Step 2: Run the full set** (each must exit 0): `node --experimental-strip-types scripts/test-rooms-ui.mjs`; `node scripts/build-rooms-demo.mjs`; `scripts/test-rooms-phone-ui.mjs`, `test-rooms-composer.mjs`, `test-rooms-screen.mjs`, `test-rooms-blocks.mjs`, `test-rooms-scope-paste.mjs`, `test-rooms-demo.mjs`, `test-rooms-admin.mjs`, `test-rooms-access.mjs`, `test-studio-lib.mjs`, `test-production-check.mjs` (28 of 28 as before). Also `cd studio && npx tsc --noEmit -p .` shows only the baseline `react-dom` errors.
- [ ] **Step 3: Screenshot** the demo at 390 for Home, Edit (one row open) and the bottom bar; save under the scratchpad and check against boards 1 and 3.
- [ ] **Step 4: Update the spec's status** section 2 and section 10: mark slice 1 built (list files) and state plainly that iOS Safari behavior is UNVERIFIED until Chris tests it.
- [ ] **Step 5: Commit** `git commit -m "rooms: rebuild phone bundle, record slice 1"`; push the branch. Do not merge or deploy; tell Chris what to check on the iPhone: Home grouping, a block row opening and closing, the bottom bar staying put while scrolling, no blank band at the top, Send visible in Preview.
