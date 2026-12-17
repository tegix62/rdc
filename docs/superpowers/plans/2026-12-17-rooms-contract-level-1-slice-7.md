# Rooms contract level 1 (slice 7)

**Goal:** A client sees "Review and sign" with "Waiting for signature" beside their own Adobe Sign link, and "Signed Dec 17" once Chris taps Mark signed. No Adobe API and no email handling (spec section 5, decided).

**Spec:** `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md` (Contract, level 1) and `CLAUDE.md`.

**Global Constraints:** per-person link only that person sees (unchanged); the preview person never sees a contract state; copy has no dots; labels reworded through `DEFAULT_LABELS`; a migration file `db/rooms-2026-12-17-contract-signed.sql` that Chris must run on the live D1 BEFORE deploying (also in `db/rooms.sql`, schema test proves parity); do not merge or deploy unless Chris asks.

**Review Focus:** changing a person's contract link clears an old signed date; Mark signed with no link is refused; Undo works; a second person in the room never sees the first person's state; the preview person sees neither link nor state.

### Task 1: Data and routes
- Create `db/rooms-2026-12-17-contract-signed.sql` (`ALTER TABLE room_people ADD COLUMN contract_signed_at TEXT;`), add the column LAST in `room_people` in `db/rooms.sql`, add the file to `UP` in `scripts/test-rooms-schema.mjs`, add the run line to `docs/rooms-setup.md`.
- `store.ts`: `setContractSigned(db, personId, signed: boolean, now: string): Promise<void>` (fails `Add a contract link first.` when signing a person with no link; `no such person` for a missing one); `setContractUrl` clears `contract_signed_at` when the link changes.
- `adminRoutes.ts`: `POST /people/:id/signed` body `{signed: boolean}`.
- Tests: new `scripts/test-rooms-contract.mjs` (store), extend `test-rooms-admin.mjs` (route, 400 without a link) and `test-rooms-schema.mjs`.
- Commit `rooms: contract signed state in the store and routes`.

### Task 2: Client view and wording
- `view.ts`/`clientRoutes.ts`: `viewerContractSignedAt` in, `links.contractSigned: string | null` (a short date like "Dec 17") out, only for the viewing person, never for the preview person; types in `deck/types.ts`, `deck/fromView.ts`.
- `deckData.ts` DEFAULT_LABELS: `contractSign: 'Review and sign'`, `contractWaiting: 'Waiting for signature'`, `contractSigned: 'Signed {date}'` (keep `contract`); FIELD_NAME entries in `blocksUi.ts`.
- `render.ts` `renderLinks`: signed shows `<li data-contract="signed">` with the signed words and no link; unsigned with a link shows the link worded `contractSign` plus `contractWaiting`.
- Tests: `test-rooms-deck-render.mjs`, `test-rooms-deckdata.mjs` (label count), `test-rooms-client.mjs` (two people, preview).
- Commit `rooms: the client sees Review and sign, then Signed`.

### Task 3: Studio
- `RoomScreen.tsx` people contract row: under the link field, status text (Waiting for signature, or Signed with date) and a Mark signed or Undo button (`RButton`, 44px on narrow) calling the route.
- Test: extend `scripts/test-rooms-phone-room.mjs` (phone) and a desktop check; copy in `ui/copy.ts`.
- Rebuild `public/rooms-admin`, run the Rooms suites, update the spec, commit and push, then a fresh reviewer.
