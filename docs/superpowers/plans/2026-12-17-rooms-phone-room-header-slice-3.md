# Rooms phone room header and Manage, slice 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a phone, replace the room's wrapped tab strip with a clean header (name, Copy link, Open as client, one scrolling row of update chips, Manage) and a Manage menu whose screens are What they said, People, Room settings, Close room and Turn off.

**Architecture:** Phone only (`useNarrow()`); the desktop `Drawer` and header stay exactly as they are. `RoomScreen` keeps a `screen` state (`'room' | 'manage' | 'said' | 'people' | 'settings'`); on a phone a non-room screen replaces the room body in the page flow (same pattern as the rooms list and the room being two screens), so the whole page keeps scrolling and no fixed overlay is used. The panels are the existing components (`Said`, `Details`, `WordsPanel`, the People node, `CloseRoom`), exported from `Drawer.tsx` and reused unchanged inside new phone frames.

**Tech Stack:** React 19, plain elements on the narrow path, Playwright (Chromium) against `dist-demo/rooms-demo.html`.

**Spec:** `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (section 4; decision of 2026-12-17: the menu is called Manage, and Close room and Turn off live in it). Mockup sources: `docs/superpowers/specs/rooms-ux-mockups/` boards 18 to 21 (`RoomHeader`, `MoreSheet` (now Manage), `PeopleSheet`, `SettingsSheet`).

## Global Constraints

- Slice 1 and 2 Global Constraints hold: palette ink `#1a1a1a`, navy `#002885`, navy dark `#001c5e`, light gray `#f4f4f4`, white, alert `#a31515`; Inter Tight and Gothic A1 only; drawn SVG icons, no glyph characters; square corners; no transparency; no gray text; NO DOTS in copy; phone margins 12px, touch targets at least 44px, fields 16px; plain elements on the narrow path (`RoomsTextInput`, `RoomsTextArea`, `RoomsCheckbox`, `RSelect`, `RButton`); every string from `studio/tools/rooms/ui/copy.ts`; desktop DOM, selectors and tests unchanged.
- After changing any Rooms tool file: `node scripts/build-rooms-admin.mjs` and commit `public/rooms-admin/`.
- Do not merge, deploy or open PRs unless Chris asks.
- Close room and Turn off keep the existing `env.sure` confirmation dialogs (the mockup says "ask once more before they act").

## Review Focus

- A room with no person yet: Copy link opens the existing "Who is this for?" dialog instead of failing.
- A room that is closed or turned off: the header says so (alert color for Closed or Turned off) and Manage offers Reopen or Turn back on, as the desktop does.
- Rotating past 700px while a Manage screen is open: no crash; the desktop Drawer and header take over.
- Opening Manage, then People, then Back twice returns to the room with the same update still selected; Android or browser back is not required.
- A room with 30 updates: the chip row scrolls sideways, the page does not.
- Revoked people are not counted in "People (n)" or listed as active (as on desktop).

---

### Task 1: Phone room header

**Files:**
- Create: `studio/tools/rooms/PhoneRoomHeader.tsx`
- Modify: `studio/tools/rooms/RoomScreen.tsx` (narrow branch), `studio/tools/rooms/ui/copy.ts` (`room` strings)
- Test: `scripts/test-rooms-phone-room.mjs`

**Interfaces:**
- Produces: `PhoneRoomHeader(props: {company: string; status: string; updateCount: number; updates: {id: number; number: number; label: string}[]; selected: number | null; onSelect: (id: number) => void; onNewUpdate: () => void; onCopyLink: () => void; onOpenAsClient: () => void; onManage: () => void})` and `COPY.room` keys `manage, copyLink, openAsClient, newUpdate, active, closed, off, updates`.

- [ ] **Step 1: Write the failing test** `scripts/test-rooms-phone-room.mjs` (Playwright, 390x844 touch, boot helpers as in `test-rooms-phone-layout.mjs`; usage line). Open Halfmoon Coffee. Assertions: `[data-phone-room-header]` exists with the company name, a line "Active, N updates", buttons "Copy link", "Open as client" and "Manage"; the update chips are in one row (`[data-update-chips]` height under 56px at 390 wide and `scrollWidth >= clientWidth`), one per update plus "New update", and tapping a chip selects that update (the composer shows "Update N"); there is no `[data-drawer]` on the phone; `Open as client` calls the existing open (read `window.open` calls through `page.on('popup')` or a stub); no sideways scroll; no dot-like character in the header text. Desktop (1500px): `[data-drawer]` is present and `[data-phone-room-header]` is not.
- [ ] **Step 2: Run it.** Expected: FAIL (no `[data-phone-room-header]`).
- [ ] **Step 3: Implement** `PhoneRoomHeader` (title 28px Inter Tight, status line, two `RButton` side by side, a horizontally scrolling chip row of 40px chips with the selected update in the gray plus navy outline style, a dashed "New update" chip) and the `COPY.room` strings. In `RoomScreen`, when `narrow`, render it instead of the old header and `Drawer`; all handlers are the existing ones (`copyFor`, `openAsClient`, `newUpdate`, `setSelected`, `setFirstPerson` when there is no person). Desktop JSX byte-identical for `!narrow`.
- [ ] **Step 4: Run** the new test plus `test-rooms-phone-ui.mjs`, `test-rooms-composer.mjs`, `test-rooms-screen.mjs`. Expected: pass.
- [ ] **Step 5: Commit** `rooms: phone room header`.

### Task 2: Manage screen, What they said, People, Close and Turn off

**Files:**
- Create: `studio/tools/rooms/PhoneManage.tsx`, `studio/tools/rooms/PhoneSheet.tsx`
- Modify: `studio/tools/rooms/Drawer.tsx` (export `Said`, `Details`, `CloseRoom`, no behavior change), `studio/tools/rooms/RoomScreen.tsx`, `studio/tools/rooms/ui/copy.ts`
- Test: extend `scripts/test-rooms-phone-room.mjs`

**Interfaces:**
- Consumes: Task 1.
- Produces: `PhoneSheet(props: {title: string; backLabel: string; onBack: () => void; children: ReactNode})` (a back link with the drawn back icon, a centered title, content below, in the page flow); `PhoneManage(props: {noteCount: number; peopleCount: number; onOpen: (screen: 'said' | 'people' | 'settings') => void; closeRoom: ReactNode})` listing What they said (n notes), People (n people), Room settings, then the room-level actions under "The room itself" (the existing `CloseRoom` node).

- [ ] **Step 1: Extend the failing test.** Tapping Manage shows `[data-phone-manage]` with rows "What they said", "People" and "Room settings", and the Close room / Turn off controls (from `CloseRoom`; a closed room shows Reopen). Tapping What they said shows the existing Said panel (textarea labelled "What they said", the decision checkbox, Save) and its back link reads "Manage"; saving a note adds it (count in Manage goes up by one after going back). People shows each active person with Copy link, New link and Revoke and an Add person form; Add person with a name adds one (count in Manage goes up) and the new-link card appears; a revoked person is not counted. Back returns to Manage, back again to the room with the same update selected. Rotating to 1500px with a Manage screen open shows the desktop room with no page error. No sideways scroll; no dot-like character in any new copy. Expected on run: FAIL.
- [ ] **Step 2: Implement** `PhoneSheet`, `PhoneManage`, the `screen` state in `RoomScreen`, and the Drawer exports. The People node already exists in `RoomScreen` (`people`); pass it in. Plain elements only.
- [ ] **Step 3: Run** the extended test, `test-rooms-phone-room.mjs` and the Task 1 suite list. Expected: pass.
- [ ] **Step 4: Commit** `rooms: Manage on a phone with What they said, People, Close and Turn off`.

### Task 3: Room settings screen

**Files:**
- Create: `studio/tools/rooms/PhoneSettings.tsx`
- Modify: `studio/tools/rooms/RoomScreen.tsx`
- Test: extend `scripts/test-rooms-phone-room.mjs`

**Interfaces:**
- Consumes: `PhoneSheet`, the Drawer exports (`Details`), `WordsPanel`.
- Produces: `PhoneSettings(props: {env: Env; full: RoomFull; reload: () => Promise<unknown>; onChanged: () => void})`: accordion rows, one open at a time: Room details (`Details`), Words and look (`WordsPanel` with `noStages`).

- [ ] **Step 1: Extend the failing test.** Room settings from Manage shows rows "Room details" and "Words and look", none open at first; tapping Room details opens it and shows the company field, and editing the company name and leaving the field saves it (the room list shows the new name after going back to Rooms); tapping Words and look closes Room details and opens Words and look; Paste scope from contract is reachable and opens its dialog; no sideways scroll at 360px. Expected: FAIL.
- [ ] **Step 2: Implement** `PhoneSettings` as an accordion (same row style as `PhoneBlockList`, one open at a time) around the existing panels, and wire the `settings` screen.
- [ ] **Step 3: Run** the extended test and `test-rooms-scope-paste.mjs`, `test-rooms-screen.mjs`, `test-rooms-composer.mjs`. Expected: pass.
- [ ] **Step 4: Commit** `rooms: Room settings on a phone`.

### Task 4: Rebuild, verify, record

**Files:**
- Modify: `public/rooms-admin/` (generated), `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (status)

- [ ] **Step 1: Rebuild** `node scripts/build-rooms-admin.mjs`; confirm a new `app.js?v=` hash.
- [ ] **Step 2: Run the full set** (each exit 0): `scripts/test-rooms-ui.mjs`, `test-rooms-arrange.mjs`, `test-rooms-phone-ui.mjs`, `test-rooms-phone-layout.mjs`, `test-rooms-phone-room.mjs`, `test-rooms-composer.mjs`, `test-rooms-screen.mjs`, `test-rooms-blocks.mjs`, `test-rooms-hand.mjs`, `test-rooms-scope-paste.mjs`, `test-rooms-admin.mjs`, `test-rooms-demo.mjs`, `test-rooms-access.mjs`.
- [ ] **Step 3: Screenshots** at 390 of the header, Manage, People and Room settings; compare with boards 18 to 21.
- [ ] **Step 4: Update the spec** section 2 (slice 3 built on the branch, unverified on iOS Safari; desktop header and the desktop Manage panel still to do). Commit and push; do not merge or deploy.
