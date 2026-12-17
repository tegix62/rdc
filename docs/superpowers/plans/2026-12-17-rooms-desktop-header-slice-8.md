# Rooms desktop header and Manage (slice 8)

**Goal:** The desktop room header matches the phone one (board 22): the room name, its status and update count, its client address, Copy link, Open as client and Manage, then the updates as a row of chips. What they said, People and Room settings sit behind Manage. Same fonts, square corners and colours as the phone shell.

**Spec:** `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (desktop restyle, Manage) and `CLAUDE.md`.

**Global Constraints:** two fonts, navy/ink/white/light gray plus the one alert red (closed and turned off show in `COLOR.alert`, replacing the old `#b3261e`), square corners, no transparency, no gray text, no dots in copy (update labels read "Update 1, Nov 18", not "Update 1 · Nov 18"); every word in `ui/copy.ts`; the phone path stays exactly as it is; existing test hooks keep working (`[data-room-header]`, `a[data-room-address]`, `[data-drawer]`, `[data-strip]`, button names Copy link, Open as client, New update, Open update N). Reused Sanity panels inside Manage (Said, People, Details, Words, CloseRoom) are NOT restyled here (recorded debt). Do not merge or deploy unless Chris asks.

**Rulings from the start:** Manage opens as a row of tabs and a panel under the header, not a side panel (a side panel would resize the composer; every test and the layout assume full width); Close room and Turn off stay under Room settings on desktop for now.

### Task 1: Header, chips and Manage
- Create `studio/tools/rooms/DesktopRoomHeader.tsx` (props: company, slug address, status, updates (id, number, label), selected, copied, manageOpen, onSelect, onNewUpdate, onCopyLink area (a node, so the several-people menu keeps working), onOpenAsClient, onManage).
- `RoomScreen.tsx`: the desktop branch uses it in place of the old header and the `lead` chips; `Drawer.tsx` loses `lead` and shows its tab strip only when told Manage is open.
- Tests: new checks in `scripts/test-rooms-screen.mjs` (header text, chips, Manage hides and shows What they said, People (n) and Room settings; selected chip look; closed status in alert red; no dot-like character in the header; chips are buttons with names Open update N); update the helpers that reach the drawer tabs to open Manage first (`dtab`, `scripts/test-rooms-words.mjs` `drawer`/`showWords`, screen lines for People, Room settings hover, Add person).
- Rebuild `public/rooms-admin`, run every Rooms suite, update the spec, commit and push, fresh reviewer.
