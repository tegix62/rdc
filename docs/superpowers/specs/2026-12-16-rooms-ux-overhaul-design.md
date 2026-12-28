# Rooms UX overhaul: phone first, one system with desktop (design)

Status: MOSTLY DESIGN. Slice 1 of section 10 (phone shell) is BUILT on a branch and NOT yet
verified on a real iPhone (see section 2). Everything else in sections 3 to 10 is design only.
The phone support that is built and live is listed in section 2. Mockup sources: `rooms-ux-mockups/` (README there
lists every board). Live copy: https://claude.ai/artifact/FAnVrD8YLzjiHp3ChYkuzf

This file exists so a new chat can pick the work up cold. If you are that chat: read
sections 1, 2 and 12 first, then the section for the piece you were asked to build. Do not
re-ask Chris what is already decided here; do ask about anything in section 11.

## 1. Who this is for and what Rooms is for

Chris (Rumeau Design Co). He uses Rooms from his iPhone a lot, often tired and last minute:
set up a quick room after a promising call, put scope and contract up for e-signing, throw
up a mood board for a prospect, set the weekly rhythm for an existing client. At a desktop
he does the Loom video and arranges sketches (cutouts, layout dealing). Sometimes everything
happens on the phone: he photographs sketchbook pages, crops, and uploads them.

What a room does for him: send updates fast, and hold clients accountable to checkpoints
without being overbearing, so nothing arrives as a surprise (scope creep, Slack chatter).
It also PROTECTS preliminary work: the client only ever gets a smaller watermarked copy of a
sketch. Originals stay private. Verified in code 2026-12-16: `clientRoutes.ts` streams the
client version for sketches and mood-board images; only the "file" kind (final deliverables)
streams an original, on purpose. Keep it that way.

## 2. What is already built and live (do not redo)

Merged to main and deployed (PRs up to #104):
- Phone support for the Rooms tool: list and room as two screens, sticky back bar,
  Edit/Preview tabs, only the open pane mounted, 16px fields, hover effects only under
  `@media (hover: hover)`.
- iOS Safari paint bug workaround: Sanity UI TextArea/TextInput leave the top of the page
  unpainted. On narrow screens `RoomsTextArea` / `RoomsTextInput` render plain elements.
  Do NOT reintroduce Sanity UI text fields on the narrow path.
- Standalone first-party page `https://rumeaudesign.co/rooms-admin/` (Safari ITP blocks the
  Access cookie inside the sanity.studio iframe). Built by `node scripts/build-rooms-admin.mjs`
  into `public/rooms-admin/` and COMMITTED: rebuild after any Rooms tool or StudioLook change.
- SLICE 1 (built 2026-12-16 on branch claude/affectionate-newton-747g7b, plan
  docs/superpowers/plans/2026-12-16-rooms-phone-shell-slice-1.md; NOT merged to main at the time of
  writing; NOT verified on iOS Safari, only in Chromium at 390 and 360px): shared tokens, button states
  and the single copy file (`studio/tools/rooms/ui/`: tokens.ts, states.ts, copy.ts, Icon, RButton, RTag);
  `PhoneBlockList` (one block row open at a time, two-tap Remove, Add opens the new block); a phone bottom
  bar with Edit | Preview and Send in both panes (Composer narrow branch); `PhoneHome` (rooms grouped
  Active / Pitches / Closed, big New room button). Desktop is unchanged and its tests pass. Pure tests:
  `scripts/test-rooms-ui.mjs`; browser tests: `scripts/test-rooms-phone-ui.mjs`.
  NOT in slice 1: the room header (still the old wrapped tab strip on phone), Settings, People, due-date
  grouping on Home (needs cadence data), per-row status tags, desktop restyle, and Undo after a removal
  (section 3 asks for it; on phone the second tap of Remove is the confirmation and a tap within 400ms of
  arming is ignored as a double tap, so for now a removed note's words are gone).
  SINCE 2026-12-23: Undo and Redo (`studio/tools/undo.ts`, shared with Pages) sit in the room's header and the phone's top bar and
  cover an open update; Remove is one tap and asks nothing. What a sent update shows at once (stage, video, quote, mood board) still asks.
  The line across the top of a client's page: company, each update, You picked, Page n of m, the question; every item goes somewhere.
  MENU, 2026-12-24 (Chris, after the second round of pretend clients): the Menu opens on a computer too, from the top line beside Page n of m.
  It holds the contract, Pay, a message box to Chris (kept in What they said and emailed; not in a closed room), the timeline and What's
  included, none of which a computer showed before. While a contract is unsigned, Review and sign also stands in the top line (before a waiting
  question, which is on the page and in the Menu). Beside it: "I'll mark this signed when it reaches me". Check: `test-rooms-menu.mjs`.
  `/rooms-admin/` needs a height of its own on a computer (build-rooms-admin.mjs); without it every room is blank. Check: `test-rooms-admin-page.mjs`.
  PICKS AND NOTES, 2026-12-24 (Chris, after AI-played clients tried a made-up room): the picks line with Send my picks is in EVERY room, not
  only Browse (before this, picks in other rooms never reached Chris). A note can be written on any sketch, picked or not, so "too busy" needs
  no pick; the words stay when a pick is dropped. Notes and Sent are kept in that browser (localStorage, one set per person); another device
  starts empty. Send emails CHRIS the numbers and the words, never pictures (Chris: the pictures stay in the room), and logs it in What they
  said, where each person's picks also show as they stand, marked when not sent yet. Yes and No look alike until answered. New sketches say
  "Work in progress. Property of Rumeau Design Co. For internal process review only; not a final deliverable." INTERNAL stays in the mark (Chris).
  Not built: "none of these", two sketches side by side, how long each sketch was looked at. Check: `scripts/test-rooms-picks-client.mjs`.
  SINCE 2026-12-24: Send saves what is on the screen first and sends nothing if that fails; a failed save goes along with the next one.
  A dropped connection or being signed out is a message over the work with Retry (it also retries by itself when back online), never a
  screen in its place. A public file tells the two apart (`reachable`, RoomsTool). Checks: `scripts/test-rooms-connection.mjs`.
- SLICE 2 (built 2026-12-17 on branch claude/affectionate-newton-747g7b, plan
  docs/superpowers/plans/2026-12-17-rooms-phone-layout-slice-2.md; NOT verified on iOS Safari): layout from a
  phone. Phone format shows only Shuffle all layouts and Sets (Shuffle reseeds the phone layout; Grid, Try
  another and hand pages affect the 16:9 and 3:2 pages only); 16:9 and 3:2 show one page at a time with a
  page bar (Previous, Next, Try another layout, Keep this layout, Arrange this page by hand); the Arrange
  panel sits under the page (select a box, direction pad, Smaller and Bigger, Snap to grid, Move off this
  page, Page earlier and later). Files: PhoneLayoutBar, PhonePageBar, ArrangeSheet, arrangeSteps.ts,
  ui/RSelect, Preview `compact`. Tests: scripts/test-rooms-phone-layout.mjs, test-rooms-arrange.mjs.
  Cover pages cannot be arranged by hand (as on desktop). Touch dragging inside the preview frame is
  untested on a real iPhone. Also in 2026-12-17: RoomsCheckbox (plain checkbox on phone) after a
  tap-anywhere-toggles bug in What they said; cause on iOS not reproduced.
- SLICE 3 (built 2026-12-17 on branch claude/affectionate-newton-747g7b, plan
  docs/superpowers/plans/2026-12-17-rooms-phone-room-header-slice-3.md; NOT verified on iOS Safari): the room on a
  phone. A clean header (name, status and update count, Copy link, Open as client, one scrolling row of update chips,
  Manage) replaces the wrapped tab strip; Manage opens as screens that replace the room (What they said, People, Room
  settings as a two-row accordion, plus Close room, Turn off and Reopen), each with a back link. The panels are the
  desktop's own, reused. Files: PhoneRoomHeader, PhoneManage, PhoneSheet, PhoneSettings, Drawer exports. Test:
  scripts/test-rooms-phone-room.mjs. Not done: Manage's room actions still use the desktop's Sanity buttons (their look
  does not match yet), the desktop header and a desktop Manage panel (mocked as board 22).
  Reused-panel debt on phone: middle dots and gray text in What they said, People and Referrals, 40px Sanity buttons
  (Close room, Turn off, New link, Revoke, Add person) and a Sanity Select in Words and look; fix when the desktop is
  restyled onto the shared parts. On a phone Copy link in the header copies when there is one person and opens People
  (each person has their own Copy link) when there are several.
- Existing features this design builds on: scope paste (`PasteScope`), Contract link (per
  person) and Payment link (docs/rooms-setup.md), blocks, sets, Shuffle / Try another layout /
  Keep this layout, hand-made pages, upload queue (`studio/tools/rooms/upload.ts`).

### Dec 23: one shell with Pages, and typing on the page

Built, not merged until Chris has seen it. Sending, signing, watermarks and what a client receives did not change.

- One top bar (`tools/ToolBar.tsx`) and one list (`tools/DocList.tsx`), both shared with Pages. The list of rooms folds away; the
  back arrow opens it over the work.
- New room is a plus by Active. It asks for the name and the kind, nothing else. People and their contract links are under
  Manage, People; the scope is under Room settings.
- His own words are typed on the preview (`rooms/previewWords.tsx`): your words, a text's heading and words, what happens next. One
  press goes from one text into another. A text just added has the cursor, and the first letter goes over "New text".
- Undo and Redo work from the keys wherever the last press was, the preview's frames too (`passUndoKeys` in `tools/undo.ts`).
- On a phone, People and Add a block are whole on the screen.
- Not possible yet, each needs the server: changing a question's wording once it is added; unread marks in the list of rooms.

### Dec 24: round three of pretend clients

- Sketches 6 to a page (Chris picked it from pictures): `inside: 'large'`, "Sets: 6 to a page". Each sketch once, in number order, on
  pages of their own; no page of larger ones. `createUpdate` writes it on new updates only, so updates already sent do not change, and a
  way Chris chose (on the last update or the room) is kept. A phone deals as before. A mood board keeps its scatter.
- A mood board says "Mood board", nothing longer (`boardTitle`). The older `moodboard` word stays in picture names and in updates
  saved with the board as their set, because the goldens hold it.
- Mark paid beside Mark signed: one per room, kept in `room_settings` as `paid:<room id>` with the room's link; a new link is a new
  payment. Pay is in the client's top line once their contract is signed and until it is marked paid; a question goes before it.
- Final files stay a plain list of names. Headings by file type were built and taken out the same day: Chris does not want to be locked
  into them.
- The Studio's preview of a draft shows the Menu, Review and sign, Pay and Paid as the client's page will (Chris asked). It is only told
  that a contract waits or is signed (the one still to sign first), never the link itself. "Open as client" still shows sent updates only,
  with no contract.

## 3. Design language (decided with Chris)

Source of truth for the site: `src/styles/parts/01-base.css` tokens and the header of
`src/styles/room.css`. The tool follows the same family.
- Colors: ink `#1a1a1a`, navy `#002885`, navy dark `#001c5e` (pressed), light gray `#f4f4f4`
  (blocks, panels, disabled fill), white, and ONE new color: alert `#a31515`, accepted by
  Chris, used ONLY for overdue, errors and the second tap of a removal. Ink is kept (a
  proposal to retire ink fills was dropped).
- Two typefaces only: Inter Tight (headings, labels, tags, buttons) and Gothic A1 (body,
  fields). No third font: arrows, chevrons, checks are drawn icons, not glyphs.
- Square corners. No hairline rules between things (separate with spacing and `#f4f4f4`
  blocks). No transparency of any kind, no gray text: hierarchy comes from size and weight.
  (Today's `SketchDrop.tsx` number bar uses `rgba(255,255,255,.9)`: replace with solid white.)
- NO DOTS anywhere in copy or UI: no middle dots, no ellipsis characters, no truncation with
  dots. Use commas or plain wording; let text wrap.
- Navy means act (one primary action per screen, links). Statuses use form: solid ink tag =
  needs you, outlined = waiting on them, plain text = on track, navy check = done, alert red
  fill = overdue. Navy and ink are only 1.4 to 1 apart in contrast, so shape and wording
  must carry meaning, never color alone.
- Buttons: default, pressed, keyboard focus (site's 2px navy ring), disabled, busy, done.
  Disabled = dashed outline on light gray with a line saying what is missing. Busy = label
  stays, a 4px bar fills the bottom (no spinner, no ellipsis). Remove = two taps: the first
  turns the button alert red and reads "Tap again to remove", reverting after 4 seconds, then
  Undo. Full matrix: board 6.
- Phone margins 12px. Touch targets at least 44px.
- OPEN: "selected" style. Boards 7 to 9 use light gray fill + 2px navy outline; boards 1 to 6
  use solid navy fill. Pick one (recommended: gray + navy outline, keeps solid navy for the
  one primary button).

## 4. The system (phone and desktop share it)

Shared tokens and a few parts (Button, Field, Tag, BlockRow, Sheet) used by both layouts.
Desktop is restyled to match because the phone flow is clearer than the current desktop
(Chris, 2026-12-16): lifting the earlier "do not change desktop" rule.

Screens (boards in the mockups):
1. Phone Home: rooms grouped Needs you / Waiting on them / On track, big New room button.
2. Phone New room: company, their email, kind (Pitch, Weekly, Project), optional Adobe Sign
   link and pasted scope. Kind pre-loads a kit (section 5).
3. Phone Room Edit: one row per block, one open at a time; Edit | Preview and Send to client
   pinned at the bottom; drag handle dropped on phone (use up/down).
5. Desktop: rooms list | room (same rows, open block holds Starts a new page, up, down,
   Wording, Remove) | preview. No Edit/Preview tabs on desktop.

## 5. New product pieces

BUILT on the branch (slice 9, plan `2026-12-17-rooms-kits-slice-9.md`): a kit IS a template (stages plus the starting block order). Migration `db/rooms-2026-12-17-kits.sql` (INSERT OR IGNORE, safe twice; run on the live D1 BEFORE deploying) adds Pitch (cover, your words, mood board, what happens next; stages Pitch, Decision) and Weekly (cover, progress, questions, what happens next, files; stage Weekly); Brand identity is the Project kit. New room is one screen (`NewRoomForm.tsx`, phone and desktop): company, address, their email, Kind, optional contract link, Create room or Create and copy link (makes a first person named after the company, with the email and contract link; copies their link). NOT built: scope paste at creation (use Paste scope in Room settings), a per-kit default cadence, status 'pitch' (still retired; a pitch is just an active room made from the Pitch kit).

Kits: Pitch (cover, scope, mood board, contract), Weekly (progress, questions, next, files),
Project. Each sets status, blocks, wording and default cadence. NOT YET DEFINED in detail:
the exact block list per kit (ask Chris, propose a list).

BUILT on the branch (slice 11): `rooms.cadence_days` (migration `db/rooms-2026-12-17-cadence.sql`, run on the live D1 BEFORE deploying; also `ALTER TABLE rooms ADD COLUMN cadence_days INTEGER;` in the console). "Update every (days)" in Room settings (1 to 90, blank for none); the next update is due that many days after the last one SENT (or after the room was made if none went out); the admin room list carries `dueDays` and `dueAt` (`src/lib/rooms/cadence.ts`); the desktop list and the phone Home show "Overdue 3 days", "Due today" or "Due in 6 days" and put the most urgent room first inside its group; a room made from the Weekly kit starts at 7 days. NOT built: automatic reminders to Chris (Pages Functions have no scheduler; needs a decision: a scheduled GitHub Actions job that emails him, or none), and the client nudge (see below).
Cadence and due dates: each room has "next update due"; Home sorts by urgency; reminders go
to Chris, not the client.

Carry-forward: a new update starts pre-filled with the last one's open questions, next step
and progress stage.

Parked for later: a new block against scope creep: log an out-of-scope ask in one tap, the
client sees it recorded, Chris can promote it into scope. Needs a new block type.

Client nudge: one quiet reminder in Chris's voice if a question sits unanswered N days;
Chris sets N. Wording must not nag.

Contract, level 1 (decided; no Adobe API, no email handling):
- Contract step in the New room kit: paste the Adobe Sign link, optionally the scope text
  (existing scope parser).
- Client sees "Review and sign" (link out to Adobe Sign); room state: Waiting for signature,
  then Signed with a date after Chris taps Mark signed.
- BUILT on the branch (slice 7, plan `2026-12-17-rooms-contract-level-1-slice-7.md`): per-person contract link (already existed), a signed date `room_people.contract_signed_at` (migration `db/rooms-2026-12-17-contract-signed.sql`, run on the live D1 BEFORE deploying), Mark signed and Undo in the People list (desktop and phone, `POST /people/:id/signed`), and the client's links list showing "Review and sign" with "Waiting for signature", then "Signed Dec 17" with no link. A new contract link clears an old signed date. The preview person sees neither. The kit step (contract in the New room kit) waits for the kits slice. Open minors: the old `contract` label key is unused now (rewording it has no effect); a missing person on Mark signed answers 400 rather than 404; the button is not disabled while a tap is in flight.
- Level 2 (Adobe Sign API: send template, webhook, signed PDF back) and email forwarding
  detection were deferred by Chris ("I don't want to do email stuff right now"). Needs
  confirmation that his Adobe plan includes API access before ever starting it.

## 6. Layout dealing on phone (boards 7 to 9)

The dealing feature (Shuffle all layouts, Try another layout, Keep this layout, Grid
six/rail, Sets dealt/grid/cluster/gather, Lines, Wide pages, drag boxes, Snap to grid, Move
off this page, Add to this page, drag pages in the rail) is a desktop-first task. On phone it
stays available without dragging: previous/next page, the same buttons, and an Arrange sheet
(select a box, direction pad, Smaller/Bigger, Snap to grid, Move off this page, Page
earlier/later); touch drag is optional. NOT mocked: Reshape when a dealt page is taken over
by hand, the "only one layout" message, Wide pages on phone.

BUILT (slice 13, per-block looks on the phone): in the Phone format (phone and desktop) a "Block looks on the phone" panel (`PhoneLooks.tsx`) lets Chris pick how the cover (white, ink, either with the stage as the title), the sketches (grid, cluster, gather, gather with a lead, browse), the mood board (grid, cluster) and What happens next (white, ink) look, or leave a block on Dealt. The choice is saved as `layout.phoneLooks` (validated in `deckData.ts`), applied after the deal in `phoneOrder` so every other block keeps the look it was dealt, survives Shuffle all layouts, and is what the client's phone shows. Browse is the Sets choice, never a look: with Sets: browse on, the sketches row says so and the looks leave the set alone (the client's browse bar depends on it). Not carried to NEW updates (a new update starts on Dealt), nor by Save as setup or Use this layout for future updates. Decisions: a panel of buttons under the toolbar rather than tapping a block in the preview; no free resizing or reordering inside a set on the phone (those only make sense on the grid).

BUILT (layout play, 2026-12-18; Chris: the fun of Rooms is playing with different grids and mixing things on the PHONE): one layout bar (`LayoutBar.tsx`) for desktop and phone replaces the old toolbars: the format chips (16:9, 3:2, Phone), Lines and Wide pages (desktop), and the grid (six columns, rail) and the Sets choices (dealt, grid, cluster, gather, gather with a lead either side, browse) as small drawn pictures you tap (`LayoutSwatches.tsx`), plus Shuffle all layouts. One page bar (`PhonePageBar.tsx`) on both: Previous and Next, Page N of M, Try another layout (re-deals only this page), Keep this layout, and on a Sketches shown large page its own controls (1 to 4 large, Edge to edge). On a phone Arrange: tap a box on the page to select it (only the selected box takes the drag, so the rest of the page still scrolls; its name and bigger grips show without hovering), drag it, or use the buttons, and Trade places with another box swaps their places and sizes (`swapBoxes`; refused, leaving the page alone, if text would end up under 8 units wide, a picture under 4, anything new would overlap, or the two are parts of one block). The touch rules (select first, only the selected box drags) apply only while the Arrange panel is open; on a wide touch screen (an iPad) every box takes touch as before. Tested with touch-style pointer events in Chromium only: real iPhone dragging is unverified. NOT built: moving a single box to another page (whole pages move earlier or later), and swiping between pages.

BUILT (phone editing, 2026-12-18, after Chris: on a phone, Preview then Phone, "I can't drag anything", and "edit this by hand" should not be a button I have to press): (1) On a phone, the page you are on in 16:9 opens ready to edit: the Arrange controls are already there (Done hides them for that page, and a button brings them back); a draft with no saved running order has its list saved as soon as you step into the pages (a sent update keeps the button, so viewing never marks it changed). (2) The Phone preview is editable by touch: tap a block to select it (outlined), then drag it to a new place in the scroll, or use Move up and Move down; its looks (cover, sketches, mood board, What happens next) are chosen from the same bar (`PhoneBlockBar.tsx`, `phoneEdit.ts`, `wirePhoneEdit` in `Preview.tsx`). Each block on the phone carries its block id (`Block.id`), and only the Studio preview marks them (`tagBlocks`; the client room's markup is unchanged). Moving a block changes the running order (the same list the form shows), relative to the blocks the phone shows. The cover stays on top. Review fixes: the block bar sticks just above the phone's bottom bar (it was at the foot of the whole scroll); a tap is read from the finger itself (pointer down and up in the same place) because iOS sends no click for a tap on text or a picture; the opening words stay on the cover when a move would put a block in front of them (it lands behind them); the preview is not redrawn on every tap (a stable draw function, and the selection style is set without redrawing); pictures cannot be dragged as images or long-pressed. Moving a block changes the one running order, so the desktop pages follow (the bar says so). Tested with touch-style pointer events in Chromium only: real iPhone dragging and scrolling still need checking.

BUILT (UI cleanup, 2026-12-18, after a review of the screens; branch `claude/loving-cerf-ocp1mc`): the page comes first on a phone and the controls fold away. `LayoutBar` shows the format (three joined choices), Lines and Shuffle (an icon, secondary, so Send is the one primary) and, on a narrow screen, one options button that opens the Grid, Sets and the phone's block looks (`more`). Grid and Sets are pictures without captions, on one row on desktop; Block looks are pictures too (`PhoneLooks`, swatches white, ink, with the stage as the title). The page bar is one row on desktop, the plus wears the navy edge, the rail plus is white with a navy edge. In the desktop block list each row's controls (new page, up, down, Wording) show on hover, focus and the open row (always on a touch screen), a block whose editor is on show no longer repeats its words in its row, there is no truncation with dots, and the grip and arrows are drawn icons. Also: the room header (phone and desktop) shows Copy link and Open as client as icon buttons beside Manage, so the phone header is one row; the block list's add is called Add a block (as on the phone) and the page bar's plus says what it adds, so the two no longer share a name; the sketch number bar is solid white (it was transparent) with a bigger remove target. Also: a click or a tap on empty page (not only a drag) asks what goes there and puts one cell-sized box on the free cell nearest the click (`cell` in `addElement`); a finger taps because it drags the page; Room (the client room's three tracks over its six columns) is a fourth Grid choice, dealt like Six and snapped to its tracks. Decisions, not gaps: the update chips on a phone are one scrolling row (a clipped first chip is the scroll cue); the address link and Open as client both open the room as the client (a tested choice). Still not built: the Post lattice (52 units wide, not the 58 of a page), choosing an already uploaded sketch for an image, swiping between pages (the page bar has Previous and Next).

BUILT (phone Layout tray and handle, 2026-12-18, after Chris could not scroll a selected tall block and found the tray unclear; branch `claude/laughing-albattani-d8vvd2`): the phone's two tabs are now Content (the block list, words, uploads) and Layout (the preview, where the arranging happens). In the Phone preview a selected block no longer takes every touch (it was `touch-action: none` on the whole block, so a block taller than the screen trapped swipes): a 44px navy handle drawn at the block's top right takes the drag, the rest of the block scrolls as normal, and the page scrolls along while the finger is near the top or above the bottom bar (`syncGrip` in `Preview.tsx`). The tray (`PhoneBlockBar`) is one row of Move up and Move down (icons), Looks and Words, with the name and Done above; Looks opens the choices only when tapped; Words opens that block's row on the Content tab (`startOpen` in `PhoneBlockList`). The line saying a move changes the running order for the desktop too was dropped from the tray. Chromium only: real iPhone scrolling and dragging by the handle unverified. Open: whether a phone should open on Layout instead of Content (Chris works there); not changed, many tests assume Content first.

## 7. Sketches block (boards 10 to 12) and 200 sketches

The block: drop zone (whole block takes a drop on desktop), numbered in filename order,
grid with number and remove, drag to reorder in a draft, order locked once sent, removal
confirm ("The client sees it at once. Its number is retired, never reused.").
Phone: full sheet, 3 columns, select a sketch then Earlier / Later / Remove.

Scale (Chris has up to 200 sketches, usually bulk upload and number, sometimes reorders to a
pattern, clients browse and pick a favorite; sections and groups never used):
- Measured with `scripts/stress-rooms-sets.mjs`: compose time is a few ms; 36 and 100
  sketches both fit ONE desktop page (about 46px tiles at 1440px wide, an estimate), 200 fit
  two. That is the failure Chris saw in his stress test. Phone already chunks into runs of 15
  with range labels (`chunk15`) in 4 columns with lazy images: usable but a long scroll.
- Decision (proposed, awaiting a yes): above about 24 sketches a set becomes BROWSE, not a
  dealt composition: automatic ranges of about 24 ("1 to 24"), readable tiles (about 6x4
  desktop, 3 across phone), a number strip across the top, Go to sketch N, tap to enlarge
  with Previous/Next and Pick, and a picks tray ("Your picks: 9, 14, 20"). Below the
  threshold nothing changes. Threshold adjustable. The editor uses the same ranges.
- Editor tools for long sets: select a range (tap first and last, shift on desktop, or type
  "40 to 60"), Move to position, Move to front/back, Remove, Sort by filename, Reverse, Jump
  to sketch N, filters (Added today, later Picked by client).
- BUILT on branch `claude/affectionate-newton-747g7b` (slice 4, plan `2026-12-17-rooms-browse-big-sets-slice-4.md`, not merged or deployed until Chris says): `inside: 'browse'` in `DeckSettings`, an EXPLICIT choice in the Sets select on desktop and phone ("Sets: browse"), never automatic by size. Compose treats the set as its own pages of 24 (`BROWSE_PAGE` in `src/lib/rooms/deck/browse.ts`; desktop 6 by 4 tiles; phone 3 across with "N to M" labels). The client room has a sticky bar (`renderBrowseBar` in `deck/render.ts`, wired in `src/scripts/room/room.ts`): range buttons, Go to sketch (calm message on a bad number), and a picks tray with Send my picks. Send my picks is a REAL send: route `send-picks` in `clientRoutes.ts` emails Chris ("<person> sent their picks"), records a note "Picks: #9, #14", is rate limited, and from Chris's own preview sends nothing. The editor shows `BrowseHint` ("N sketches are hard to see on one page. Sets: browse shows them 24 to a page", Use Browse button) above 60 sketches while Browse is off. Tests: `test-rooms-deck-browse.mjs`, `test-rooms-browse-client.mjs`, `test-rooms-browse-editor.mjs`, plus `send-picks` checks in `test-rooms-client.mjs`. Verified in Chromium only, NOT on iOS Safari. Still to do: the editor's range selection and Move to for big sets. Review minors left open: Go to sketch on a hand-made (Arrange) page does not move; a mood-board set in browse is labelled by board order; the word "to" in range labels is not a rewordable label; a one-sketch page reads "1 to 1"; bar message and Sent carry across `?u=` updates and a bad entry clears on re-render; the Studio preview does not draw the browse bar; BrowseHint counts only kind sketch; the strip does not mark the current range.
- BUILT on the branch (slice 12): editor tools for long sets in the Sketches block, phone and desktop (`SketchSelectBar.tsx`, `rangeOps.ts`): Select sketches (tap tiles, Select all, or type "40 to 60" or "5, 9, 12 to 15"), then Move to front, Move to end, Move to position N, Reverse selected, Remove selected; Jump to sketch N. A sent update keeps its numbers: it offers Remove only, with the reason. Reordering 200 sketches is now two SQL statements (`reorderUpdateItems`), not four hundred. NOT built: Sort by filename (filenames are not stored), filters (Added today, Picked by client). Reviewer minors left: cadence days are counted in UTC (west of UTC a due date can read "Overdue 1 day" in the evening); setting a cadence on an old room shows its full lateness at once; pasted scope is lost if fetching the new room fails.
- NOT mocked: the client-facing Browse view (follow `room.css` rules, not the admin look),
  the editor's dense contact sheet and range-selection bar, the sent-state of the phone
  Earlier/Later bar (should be disabled with a reason).
- REMOVED (2026-12-19, Chris: "get rid of that navigating shit in the top of the sketches"): the client's Browse bar of range buttons and Go to sketch is gone. A Browse set is its pages of 24 one under the other, with the picks line at the foot and the viewer as before. `renderBrowseBar`, `browseRanges`, the Go to sketch wording keys (`goToSketch`, `go`, `noSuchSketch`, `typeANumber`; 63 label keys now) and their styles are deleted. The earlier paragraph describing the bar is history.

## 8. Upload reliability (boards 13 to 17)

Problem (code, 2026-12-16): `upload.ts` uploads one file at a time and stops the run at the
first sketch failure; the FULL ORIGINAL is sent with every photo along with the small client
copy, so a phone batch is huge; the server assigns the next number on arrival, so a retry
after a lost response creates a duplicate with a new number (numbers are never reused);
nothing is remembered if the tab closes. iOS Safari cannot upload in the background: this
cannot be fixed from a web page, only made safe and quick to resume.

Decided: originals stay private and are still uploaded (Chris: protect preliminary work).
Design: TWO PHASES. Phase 1: the small watermarked copy (fast) puts the sketch in the room
and numbered. Phase 2: the full original saves afterward, one at a time. If interrupted, the
sketches are already in the room and only originals wait. Each sketch shows an "original
saved / waiting" marker; sending is allowed with a warning ("3 originals still waiting").
Also: reserve numbers for the batch before uploading (a retry can never duplicate; parallel
uploads keep filename order; no more stop-at-first-failure), per-file idempotency, a durable
queue on the device (IndexedDB blobs) with a "did not finish, resume" banner on return, screen
wake lock while uploading (believed supported on recent iOS Safari: VERIFY ON THE PHONE),
auto retry with backoff then a per-file Retry, a pre-flight sheet (count, size, cellular
warning, possible duplicates by name and size), a verified finish ("12 of 12 in the room,
checked against the server"), and for a SENT update hold the batch and publish it together.

STATUS (slice 5, branch `claude/affectionate-newton-747g7b`, not merged): the backend and a pure engine are built. `db/rooms-2026-12-17-upload-safety.sql` (also in `db/rooms.sql`) adds `room_items.upload_key`, `room_items.original_saved` and `room_number_holds`; it MUST be run on the live D1 BEFORE deploying this code (command in `docs/rooms-setup.md`). Store: `reserveNumbers`, `addItem` with `number`, `uploadKey`, `originalLater`, `attachOriginal`. Routes: `POST /rooms/:id/numbers`, items POST with `uploadKey`/`number`/`originalLater=1`, `POST /items/:id/original`; item JSON gains `originalSaved` and `uploadKey`. Engine: `studio/tools/rooms/uploadBatch.ts` (`uploadBatch`). NOT built (slice 6): the screens (boards 13 to 17), the IndexedDB device queue and resume banner, wake lock, pre-flight sheet, verified finish, the sent-update hold, and switching the Studio off the old `uploadQueue` (still in use, still stops at the first failed sketch). Unused holds are never released (a gap, like a deleted sketch).

STATUS (slice 6, same branch, not merged): the screens are built. `UploadPanel.tsx` (pre-flight with count, size, cellular line, repeats with Skip it or Add anyway, non-pictures named; two bars while it runs; Pause; paused when the page is hidden and resumed by itself on return; a finish checked against the room by re-reading it), `deviceQueue.ts` (IndexedDB queue of the batch's blobs and reserved numbers, memory fallback when storage is unavailable, a line saying it cannot be resumed after closing), `wakeLock.ts` (screen wake lock, a line saying so when refused or missing), `UploadResume.tsx` (the "An upload did not finish" banner with Resume or Not now), an "Original waiting" tag on sketch thumbs, and a question before sending an update whose sketches still lack originals. Sketches use this path from `DropZone`; mood-board images and final files still use the old `uploadQueue`. Decisions: the pre-flight does not show the number range (the numbers are only known once reserved; the finish shows them); repeats are matched by name and size remembered on this device (the server stores no filename, and a caption would reach the client view). STILL OPEN: holding a batch back from the client of an already SENT update (new sketches appear as their copies arrive; needs a hidden state on the server), photo cleanup (another chat), and everything above is verified in Chromium only: check on a real iPhone by locking the phone mid-batch, closing the tab mid-batch, airplane mode mid-batch, and a 40-photo batch on cellular. The slice 5 migration must be run on the live D1 before deploying.

BACKEND CHANGES REQUIRED (Chris agreed to plan them): reserve-numbers endpoint, per-file
idempotency key, an "original saved" flag per item, and a way to attach an original to an
existing item afterward. Needs a migration (see `migrations/` and `store.ts` addItem).

## 9. Sketch photo cleanup (its own build; paste into a new chat)

Objective: add a step between choosing a photo and uploading so phone photos of sketchbook
pages look presentable. Rooms has no image processing today. Uploads go through
`studio/tools/rooms/SketchDrop.tsx` (`DropZone`) and `studio/tools/rooms/upload.ts`
(`makeClientVersion` in `src/lib/roomsWatermark`).
1. Crop: draggable corners with perspective straightening (manual first; auto edge
   detection later as a first guess).
2. Flatten the lighting: estimate background illumination (shadow, yellow cast, dim corners)
   and divide it out, as document scanners do.
3. Grayscale with a white point: paper near white, full tonal range of pencil and ink, mild
   contrast lift. Do NOT threshold. Faint grid lines may stay visible.
4. Adjust: before/after toggle, Brightness and Contrast sliders, apply to a whole batch.
5. Keep the original: upload the cleaned file as the client-facing copy, keep the untouched
   photo on file.
Open: on desktop drops, an opt-in toggle (off by default so Photoshop-grid cutouts are never
touched), on by default for phone camera photos. Test with synthetic photos with shadow and
yellow cast in Chromium via Playwright; ask Chris for one or two real bad-light photos to
tune. In the mockups this appears as the "Clean up lighting on photos" checkbox.

DESKTOP HEADER (slice 8, branch, not merged): `DesktopRoomHeader.tsx` replaces the old desktop header and update tabs: name, status and update count, the client address, Copy link, Open as client, Manage, then the updates as chips (the same look as the phone header; selected is the gray fill with the navy outline). What they said, People and Room settings now sit behind Manage (`Drawer` shows its tab row only while Manage is open). Rulings: Manage opens as a tab row and panel under the header, not a side panel; Close room and Turn off stay under Room settings on desktop. The reused Sanity panels (Manage panels, composer fields) wear the shared look through one scoped stylesheet, `LOOK` in `studio/tools/RoomsTool.tsx` (ink text and no gray via the `--card-*` colour variables, Gothic A1 and Inter Tight, square, solid borders, no shadows; toned cards keep their colours), not through rewritten components. The rooms list on the left is now `DesktopRoomList.tsx` (grouped Active, Pitches, Closed like the phone Home; the selected room is the gray fill with the navy outline). NOT done: the composer's desktop block list and layout toolbar structure (open row, Edit and Preview split), and per-control polish of the Sanity fields.

## 10. Build order (suggested)

1. Shared tokens and parts (no visible change by themselves).
2. Phone shell: Home, New room, block rows, bottom bar (Rooms tool, narrow path).
3. Desktop restyle onto the same parts (own step, behind tests; existing tests assume the
   current layout and will need updating).
4. Upload reliability (backend first), then sketch photo cleanup.
5. Browse mode for big sets (client room + editor ranges).
6. Kits, cadence, carry-forward, parked block, client nudge, contract level 1.
Each step: rebuild `public/rooms-admin/`, run the demo and tests (below), verify on a real
iPhone for anything touching text fields or scrolling (Chromium cannot reproduce Safari).

## 11. Open decisions (ask Chris; do not guess)

- "Selected" style (section 3).
- Exact block list per kit; cadence defaults.
- Browse threshold: built as an explicit Sets choice plus an editor hint above 60 sketches (BROWSE_HINT_FROM in `BrowseHint.tsx`); confirm Chris is happy with that rather than any automatic switch.
- Decided 2026-12-17: the room menu is called Manage (not More) and Close room and Turn off live in it, on phone and desktop.
- Browse for big sketch sets is mocked for the client (boards 23 to 25, 2026-12-17) and awaits Chris's approval: automatic ranges of 24, a number strip, Go to sketch, tap for a bigger view with Pick, a picks tray with Send my picks; phone is 3 across with a sticky picks bar.
- Room header, Manage, People and Room settings are mocked (boards 18 to 22, 2026-12-17) and await Chris's approval before building; "What they said", Stages and Words and look are not mocked yet.
- Whether to allow a client nudge at all and its wording.
- Adobe Sign API access on his plan (only for level 2).

## 12. How to work in this repo

- Branch: develop on the session's `claude/...` branch; never merge or deploy unless Chris
  asks; he has re-granted specific merge commands before. `git fetch` before branching from
  `origin/main`.
- Production needs Actions, "Deploy to production", with publish ticked; dispatch about 25s
  after a merge or the push-triggered run cancels it.
- Verify before claiming done: `node scripts/test-rooms-*.mjs`, `test-studio-lib`,
  `test-production-check`, and the demo (`node scripts/build-rooms-demo.mjs`, then Playwright
  against `dist-demo/rooms-demo.html`, desktop 1440 and phone 390).
- Never put the user's email or project details in requests to outside services.

Unverified claims in this document: tile size at 100 sketches (estimate); wake lock on iOS;
that every listed failure message exists on the server; Safari touch-and-hold drag inside the
plain-HTML phone build.

## 13. Ready-to-paste prompt for the next chat

> Continue the Rooms UX overhaul. Read `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md`
> and `docs/superpowers/specs/rooms-ux-mockups/README.md` first. Nothing in the design is built
> yet. Today I want to work on: <piece>. Ask me about anything in section 11 before deciding it.

## 13. The plus, pictures and the mosaic (Chris, 28 Dec; built)

- Add a block offers the plain things first (Text, Image, Video, Question, Files, New page), then From the room
  (Their quote, Asked and agreed, Where we are, Review and referral). Saved rooms are unchanged.
- Text is a text block (it can be made What happens next). Image adds a group of pictures with its own arrangement:
  block type `pictures`, listing item ids (numbers move when sketches are reordered). Each group is pages of its own
  where the running order puts it; its pictures leave the Sketches set; one or two take the screen. A group can
  swap to the mood board while empty. Removing a group puts its pictures back with Sketches. A new update starts
  without groups.
- Mosaic is one more way for sketches to sit (the Pages mosaic; a sketch is never cropped). On a phone it reads as
  gathered rows.
- "Sketches shown large" is a tick on Sketches, shown when the sets are not 6 to a page.
