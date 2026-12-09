# Rooms: one update screen

2026-12-09 · status: for Chris's approval

## Why

Getting a room ready for a client takes too many moves across too many places. Chris's words:
"button mayhem", "convoluted", "it doesn't need to feel like play, it needs to be efficient".
Walking the test room (testbrand), he hit, in order:

- No sign of where to start. The real chain (phase → items → update → publish) is invisible;
  the update, "the thing in the middle", is found by accident (an "Open" button at the far right).
- Items added on the room screen don't reach the update: each has to be ticked again inside a
  block of the composer (`Composer.tsx:252`). The composer then shows "Sketches · empty, not shown"
  next to a room that has items.
- Composer words mean nothing to him: running order, Own page (status or switch?), "this set is
  made from this update's sketches / the mood board", start from "this update's own order / this
  room's order", "Make this the room's order", "Date shown" (retyped every time), "Publish changes"
  (hard to see).
- The preview's page toolbar sits above pages he must scroll through: Reshape, scroll down to
  judge, scroll back up. Take over / Free / Pull in / Give back are four verbs learnt by trial.
- 13 blocks listed whether empty or not, each with Own page / ↑ / ↓ / Open; clicking a block does
  nothing.
- Room screen: phase actions sit under the phase list, not where the phase's content is; Are.na
  link at the very bottom; "Words and order" near invisible and unclear whether it is the same
  order as the update's.
- Notes: Text/Email/Call beside Note/Decision reads as one choice; "ledger" is a word nobody uses;
  Addressed / Outside scope is premature.
- Google review link should be set once (done on the unmerged branch, see State).
- "Phase", "stage", "round", "send": too many words for things. **There is one thing: the update.**

The feature is unused (only the test room). Data model and client page may change.

## What an update holds (from Chris)

- A mix chosen each time: any of a Loom, a mood board, sketches/proofs, words. No fixed recipe.
- Some updates go out before anything is signed, to hook the client.
- The mood board is alive: each update shows new pieces beside older ones, re-sorted as the work
  narrows or offers directions. A new arrangement each time, not one board that only grows.
- Sketches or proofs: 5, often 40, sometimes 100. Bulk drop must be fast; preview must stay usable
  at 100.
- Mood board sources: Are.na (used lately) picked apart piece by piece and reordered, not embedded;
  and images dropped straight into the update.

## What the client sees (from Chris)

Each update reads like a short presentation with two layers:

- **Broad:** how far along the project is and what is left, so they always carry the whole picture.
- **Specific:** today's update, which is the main event, plus what Chris needs from them.

Questions go in an obvious **"For you"** list near the top, a plate of things they must handle, not
a badge in a corner. Feedback is the hardest thing to get; most clients text or email instead. Seeing
the question is what matters; answering in the room is a bonus; Chris logs text/email answers so the
question shows answered. Wording stays dummy simple (see the client-copy note: questions as
questions, Yes/No in one tap, "Change" to undo, no jargon).

```
┌ testbrand ─ Step 3 of 7: Rough sketches ───────────────────────┐
│ Update 3 · Rough sketches                                     │
│ For you                                                       │
│   Is 11 closer than 4?   [Yes] [No]                           │
│ [your Loom]   "Narrowed to two directions, see 4 and 11."     │
│ [sketches 1–20, tap one to see it bigger]                     │
│ Where we are                                                  │
│ ✓ Mood board  ✓ Sketches  ● Choosing one  ○ Refining  …       │
│ Next: once you pick, I draw it out properly (about a week).   │
└───────────────────────────────────────────────────────────────┘
```

The broad layer (top strip, "Where we are", "What happens next") is automatic on every update.
Chris never places it; it fills from the update's stage and each stage's default wording, which he
can edit per room.

## Goals

- A room goes from New room to a client link with something in it in one screen, top to bottom.
- Anything dropped while an update is open belongs to that update. No second attach step.
- Every control on the main screen is one Chris understands without trying it.
- 100 sketches: drop once, see them numbered, preview navigable without long scrolling.
- Per-update mood board picked from one pool (Are.na pieces, dropped images, pieces from earlier
  updates), in any order.

## Non-goals

- E-signing terms and conditions / scope of work (logged for later, below).
- Changing the deck dealer, lattices or hand-page engine. Their controls move; their behaviour stays.
- Gerstner-in-rooms (parked).
- Scope-tracking workflow on notes (Addressed / Outside scope) beyond keeping existing data readable.

## Anti-goals (a failure even if it works)

- Anything reaching the client without an explicit Send. Never auto-publish.
- New design vocabulary on the main screen (blocks, running order, setups, deal, lock) unless he
  opens Rearrange.
- Generous trend spacing, pills, rounded corners (Chris's interface taste: hard edges, 1px boxes,
  compact; the thick bottom edge only on Send).
- More columns than needed.

## Approaches considered

- **A. Fix in place:** rename words, auto-attach dropped items, hide empty blocks, sticky page
  controls, collapse side sections. About a day. Keeps the phase / items / update split that caused
  most of the friction.
- **B. One update screen (chosen):** opening a room lands in the update being worked on; everything
  for that update is on one screen; the rest moves to a drawer. About 3–4 days.
- **C. Step-by-step wizard:** obvious steps, but slow when repeated with 40–100 sketches, against
  "efficient, not play".

Chris picked B and opened the data model and client page to change (the feature is unused).

## The design

### Vocabulary on Chris's side

| Today | Becomes |
|---|---|
| Phase | **Stage** — a dropdown on the update ("Stage: Rough sketches"), no column |
| Update / round / send | **Update** |
| Publish / Publish changes | **Send to client** / **Send changes** |
| Running order, blocks, setups | hidden behind **Rearrange** |
| Own page | inside Rearrange only, as a checkbox "Starts a new page" |
| Set made from items / mood board | gone: the update has **Sketches** and **Mood board** as two separate things |
| Ledger / Add to ledger | **What they said** / **Save** |
| Date shown | automatic (send date); editable in the update's "More" only |
| Make this the room's order | **Use this layout for future updates** (inside Rearrange) |
| Deal / Reshape / Lock / Take over / Free / Pull in / Give back | see Preview below |

### Room screen layout (Studio)

Two columns, one sidebar (rooms list stays as today):

```
ROOMS        │ testbrand  · Update 3 (draft)        [Open as client] [Send to client]
testbrand    │ Updates: 1 Mar 3 · 2 Mar 10 · 3 draft  [+ New update]
New room     │─────────────────────────────┬──────────────────────────────────────
Settings     │ Stage  [Rough sketches ▾]   │ [thumbnail rail: 1 2 3 4 5 …]
             │ Your words  [............]  │ ┌──────────────────────────────┐
             │ Loom  [paste link]          │ │ selected page, large          │
             │ Sketches  [drop 1–100 here] │ │ page tools on the page itself │
             │   1 2 3 … (grid, reorder,   │ └──────────────────────────────┘
             │   remove, caption)          │ Desktop | Phone
             │ Mood board [pick ▸]         │
             │ For you (questions) [+ Add] │
             │ Files (final artwork)       │
             │ More ▸ (date, next text)    │
             │ Rearrange ▸                 │
             │─────────────────────────────┴──────────────────────────────────────
             │ ▸ People   ▸ What they said (3)   ▸ Room details   ▸ Close / turn off
```

- Opening a room opens its latest draft update; if none, its last sent update read-only with
  "+ New update" prominent; a brand-new room starts with Update 1 already drafted.
- A new update copies the previous one's stage and layout and starts with empty content
  (mood board starts with the previous update's picks, since the board carries forward).
- Sections with nothing in them collapse to one line ("Loom — paste a link"). No "empty, not shown".
- Sent updates open read-only with "Edit" → changes are held and shown, then **Send changes**.
- Close room / Turn off move out of the header into the bottom drawer row, with their confirms.

### Sketches

- Drop or choose any number of images. Numbered in filename order (as today), downsized and
  watermarked (as today). Upload shows progress per file; 100 files must not block the screen.
- Items dropped here get `update_id` of the open update and the update's stage as `phase_id`.
- Grid of thumbnails: drag to reorder (renumbers within the update), caption, remove.
- Sketch numbers stay stable once an update is sent (client notes refer to "#11").

### Mood board

- One pool: Are.na pieces (channel link set in the Mood board panel, refreshed there), images
  dropped into the panel, and pieces shown in earlier updates.
- The update holds an ordered pick list from the pool. Pick, unpick, drag to order; up to 3 marked
  large (today's "anchors", renamed "Show large").
- Storage: a per-update ordered list (new column or table; builder's call) of references
  `{arena block_id | item id}`. Are.na pieces remain cached in `room_arena_blocks` and R2.

### For you (questions)

- Added on the update: a question in plain words, Yes/No answers (as today's `is_question` notes).
- Client side: shown near the top of the update as the "For you" list.
- Answers by text/email: on Chris's side each question has "They answered: Yes / No" so he can
  record it; the room shows it answered.

### Preview

- Right column: a thumbnail rail of every page, then the selected page large. Clicking a thumbnail
  selects; arrow keys move. No long scrolling to judge a page.
- Clicking a page itself (in the rail or the large view) selects it for editing (Chris, 2026-12-09:
  "click on these pages individually to select and edit them").
- Page tools appear on the selected page only:
  - **Try another layout** (today's Reshape; the large page updates in place)
  - **Keep this layout** (today's Lock)
  - **Edit by hand** (today's Take over) → hand editor; inside it, **Back to automatic** (Give back).
    "Free" and "Pull in" are renamed in the hand editor to say what they do; builder writes the
    words, Chris approves them in review.
- "Show as client, picks: N" moves into More.

### Rearrange

Opens the existing block list for this update (order, "Starts a new page", per-block wording),
showing only blocks that hold something plus an "Add" for the rest. "Use this layout for future
updates" replaces "Make this the room's order". The room-wide "Words and order" panel is removed
from the room screen; its stage names and stage wording move to Room details, its setups to
Settings.

### Drawer row

- **People:** add person (name, email). First Send with nobody added asks "Who is this for?"
  and shows the link with Copy. Link reshown on demand ("Copy link" mints a new one and revokes the
  old after a confirm; or keep today's show-once if tokens can't be reshown — builder's call,
  stated in the plan). Revoke stays.
- **What they said:** one input, one row of source (Text · Email · Call · In person), Save. Optional
  "This is a decision" checkbox. Addressed / Outside scope removed from the UI; existing data kept.
- **Room details:** company, note at the top, stages (rename, add, reorder, per-stage "Next" text),
  scope fields, review ask (uses the Settings default link; per-room override), turn-off date,
  pitch pieces.
- **Close / turn off:** status changes with today's confirms.

### Status and pitch

A room is shown to the client once an update is sent, whatever its status. "Pitch" stops hiding
updates: a pre-signing hook update (Loom + mood board) is just an update in an early stage. The
status buttons reduce to Close and Turn off. *(Builder's-check calls, made by Claude:)* the
`pitch` status is retired (new rooms start `active`; testbrand migrates); pitch portfolio pieces
stop being a room-level thing and are dropped from the UI (a hook update can show them as dropped
images). `off` still hides everything, as today.

### Editing a page by hand (Chris 2026-12-09)

Dragging should be quick, with no "Take over" step first. Dragging or resizing any box on the selected
page makes that page hand-made on the spot (today's take over, done implicitly). The page shows a
small "Made by hand · Back to automatic" line. The hand editor's words change to say what they do:

| Today | Becomes | What it does |
|---|---|---|
| Take over | (gone, implicit on first drag) | page stops being dealt |
| Free | **Snap to grid** checkbox, on by default | off = boxes move freely |
| Pull on ▾ | **Add to this page ▾** | lists parts of this update that are on other pages; picking one moves it here |
| Push off | **Move off this page** (on the box itself) | sends the box back to the automatic pages after this one |
| Give back | **Back to automatic** | page is dealt again |

### Room link always at hand (Chris 2026-12-09)

The header always shows **Open as client** (opens the room in a new tab through the hidden preview
person, from branch kind-sagan) and **Copy link** for the person's link. No URL text to select and
paste.

### Client-page bugs to fix first (Chris 2026-12-09)

- On the test room the cover's white type is not visible; it seems to sit behind the navy band of
  the "Moodboard & discovery" header. Find and fix.
- The desktop page shows scaled down where Chris expected it full size. Check both the Studio preview
  (the selected page should fill the preview column's width) and the live client page on desktop.

### Loom must not autoplay (bug, Chris 2026-12-09)

In the preview the Loom started playing muted, so a client would miss the start and only get sound
after clicking. The embed (`loomEmbed` in src/lib/rooms/deck/render.ts) must load paused with a play
button, on the client page and in the Studio preview. Verify in a browser which embed parameter
Loom honours; fix this first, it is independent of the redesign.

### Progress and earlier updates (Chris 2026-12-09)

- **Progress moves on Send** ("for now, yes"). Sending an update sets the room's current stage to the
  update's stage; every stage before it shows done, every stage after it upcoming. A stage changed on
  a draft reaches the client only when sent. A later update with an earlier stage moves progress back.
  `room_phases.status` is written by Send, not by hand; the Studio no longer has a separate control
  for it.
- **Earlier updates: undecided by Chris.** Claude's interim call: the room opens on the latest sent
  update; earlier ones stay reachable but quiet, as a short "Earlier updates" list at the end of the
  latest one (one tap each). The room-level per-stage view of items goes away. Revisit in the phone
  project, where Chris will decide how it should look.

### Notifications

Unchanged: clients are never emailed by the system; Chris texts or emails the link himself.
`notifyChris` keeps telling Chris when a client opens the room or answers.

## State to build on

- Branch `claude/kind-sagan-v7eu9n` has three unmerged commits: default Google review link in
  Settings (4ab4422), "Open as a client" with a hidden preview person (2fd937f), rooms-setup doc
  fixes (052492e). Merge these into this work first.
- Studio changes need `sanity deploy` from studio/ to show in the hosted Studio.

## Phone (separate project, next)

Most clients open the room on their phone, so the phone version is the most important view. Today it
gets little formatting. Desktop pages and the phone scroll must read as the same design across very
different shapes. That needs its own design conversation (what a phone update looks like, how a
desktop page translates), so it is a separate project right after this one. This work keeps the
Desktop | Phone switch in the preview and changes nothing in phone rendering beyond the bugs above.

## Later (logged, not in this work)

- Terms and conditions + scope of work sent for e-signature, before or after a hook update.
- Wording-alternatives table (awaiting Chris's approval).

## Left to the builder

- Exact schema change for per-update mood board picks and any migration of test data (testbrand may
  be reset).
- Whether items keep `phase_id` or derive it from `update_id`.
- Component split of RoomsTool.tsx / Composer.tsx.
- Hand-editor wording for Free / Pull in (to be approved).
- Tests follow the scripts/test-rooms-*.mjs pattern; update the ones whose behaviour changes.

## Done means

All tests pass, and a walkthrough with screenshots of: new room → Update 1 with Loom + 40 sketches +
mood board from Are.na and dropped images + one question → Send → client view on desktop and phone →
answer logged from a text → Update 2. Every remaining rough spot found in the walkthrough is listed
for Chris, not assumed gone.
