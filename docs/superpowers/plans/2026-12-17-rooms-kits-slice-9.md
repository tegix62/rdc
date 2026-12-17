# Rooms kits and the one-screen New room (slice 9)

**Goal:** New room (board 2) is one screen on phone and desktop: company, their email, a Kind (Pitch, Weekly, Project and the other templates) that sets the starting blocks and stages, an optional contract link, and Create room or Create and copy link.

**Spec:** `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (section 5 Kits) and `CLAUDE.md`.

**Rulings:** a kit IS a template (`room_templates`: stages plus the starting block order), so Chris's existing Settings and templates screen keeps editing them. Two are added by a migration: Pitch (cover, your words, mood board, what happens next) and Weekly (cover, progress, questions, what happens next, files). Brand identity is the Project kit. Scope and contract are not block types (the room menu shows them), so the Pitch kit's scope and contract come from the creation fields and the existing Paste scope panel. Scope paste at creation is NOT in this slice (the review step lives in the existing dialog). Cadence, carry-forward, the Parked block and the client nudge are later. No server routes change: the screen uses the existing create room, add person and set contract link calls.

**Global Constraints:** migration `db/rooms-2026-12-17-kits.sql` is INSERT OR IGNORE only (safe to run twice), also in `db/rooms.sql`; Chris runs it on the live D1 before deploying. Plain elements and `RoomsTextInput` on narrow; shared look; every word in `ui/copy.ts`, no dots. Do not merge or deploy unless Chris asks.

**Review Focus:** a failed add-person step still opens the new room (no second create with the same address); a duplicate address is refused with a plain message; Create and copy link with no email still makes a person named after the company; the kit's block order passes `parseBlocks` untouched.

### Task 1: Kits as templates
Migration and `rooms.sql` seeds; `scripts/test-rooms-kits.mjs` (templates present, orders parse with every block kept, a room made from each kit starts with its order); schema test includes the file; setup doc line.

### Task 2: The New room screen
`studio/tools/rooms/NewRoomForm.tsx` replacing `NewRoom` in `RoomsTool.tsx`; copy; `scripts/test-rooms-new-room.mjs` (desktop and phone: kit choice sets the blocks, email and contract link make the person with the link, Create and copy link copies a working link, a taken address is refused, no dots, 44px targets on the phone, the old template select is gone). Rebuild bundle, run every Rooms suite, update the spec, commit, push, fresh reviewer.
