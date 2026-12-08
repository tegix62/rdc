# Room decks: the client room as a dealt deck — design

Status: draft for Chris's review; his answers of 8 Dec folded in. 8 December 2026.

Builds on `docs/superpowers/specs/2026-12-03-client-rooms-design.md` (on branch
`claude/lucid-cannon-67gz2e`, "the rooms spec"). Everything that spec decided
about privacy, access, storage, watermarking, numbering, email, the Rooms tool
behind Cloudflare Access, and the pitch → active → closed → off statuses still
holds. This document replaces only **what the client sees** and adds what the
Rooms tool needs to produce it.

The approved throwaway trial is the visual reference:
<https://claude.ai/artifact/UpJPubwERg51R6knFWM2YX> (source kept at
`docs/superpowers/specs/room-decks-trial/index.html`, committed with this doc).
Where this document and the trial disagree, this document wins.

## Intent

The rooms branch built a room page from Chris's three-column sketch. It works,
but it reads as a dashboard. Chris has always pictured rooms closer to a
presentation: the flow and directness of studio proposal decks (reference:
Boring Studios' portfolio and proposal template), on the site's own grid
system, with every check-in feeling new.

From Chris, in this conversation:

- Each check-in should **feel new**, while the whole job stays one click away:
  clients need to track progress and find anything.
- **No excessive clicking.** Too little per page reads as withholding. The grid
  must look genuinely used, not sparse.
- Sketch volume is **3 to 100 per check-in** (20–50 typical; up to 300 over a
  job). Sketches must work as a lattice grid **and** as a cluster, a set
  treated as one object on the grid.
- Media rows of **1, 2, 3 or 4** pieces that can fill the page, as in the page
  builder.
- **Many clients view results on their phones.** The phone layout may be very
  different from desktop, and must be solid.
- Client-facing words must be **dummy simple**: questions as questions, no
  design jargon, done items apart from open ones.
- **Everything is rewritable by Chris** per project and scope: phase names and
  every label are defaults, not fixed text.
- Hairlines across the page come out (tried with the trial's Rules toggle).

## Goals

1. The client room at `/for/<company>` is a **deck** on desktop and **one
   scroll** on phones, built from the trial.
2. A job is told as a series of **updates** (one per check-in). Each update is
   laid out by a dealer from a fixed set of piece types, in a new order each
   time; Chris can redeal, reshape a page, or lock it, and the client sees
   exactly what he settled on.
3. Questions for the client are answered **Yes / No in one tap**, recorded
   with who and when.
4. Phase names and every client-facing label can be rewritten **per room**.
5. Pitch and closed rooms use the same pieces and look.
6. Chris writes an update in the Studio Rooms tool and sees a **live preview
   drawn by the same code** the client's browser runs.

## Non-goals

- Changing access, storage, watermarking, Are.na reading, email, or statuses
  (all as the rooms spec).
- A free-form layout editor. Chris steers the dealer (redeal / reshape / lock
  / a few settings); he does not drag boxes. (The page-builder layout tool
  stays its own project.)
- Client accounts, comments threads, or chat. Text and email stay the main
  channel.
- Real watermark artwork (still Chris's to supply; stand-in until then).

## Anti-goals (failure even if it works)

- **Private material in Sanity's public dataset** or any static build output.
  Room layout choices live with the room in D1, behind the same Functions.
- **A preview that differs from what the client sees.** One piece of layout
  code, one stylesheet, used by both.
- **Cropped sketches or logo marks.** Sketches and marks are always contained,
  with air around them; only real-life photos may be cropped (existing
  portfolio rule).
- **Designer jargon on the client's screen** in defaults.
- **A layout that changes under the client.** Once an update is published, its
  pages stay as published unless Chris changes them.
- **Transparency, rounded corners, hairline dividers, pills.** Hard square
  edges; 1px boxes only round things (sketch cells, buttons); opaque 1px
  selection.
- **Claude-chosen visual novelty.** Anything visual not in the trial gets a
  mockup round with Chris first (see Order of work).

## Constraints

- Static Astro on Cloudflare Pages; rooms run through Pages Functions
  (`functions/for/[[path]].ts`, `functions/api/rooms-admin/[[path]].ts`) with
  D1 and a private R2 bucket, as on the rooms branch.
- The rooms branch (21 commits, unmerged, never deployed) conflicts with
  `claude/kind-sagan-v7eu9n`. It must be merged first; nothing on it is live,
  so its schema can still change freely.
- Functions free tier (100k requests/day). The deck must not add requests per
  view beyond the room JSON and the images it shows.
- Fonts, colours and type sizes come from the site (`src/styles`), as the trial
  did (`--head`, `--body`, navy, ink, grey, stand-in grey).
- Three engines: Chromium, Firefox, WebKit (CI already runs all three for the
  post baseline). Real phones are mostly iPhone Safari.

## Approaches considered

- **A. Build on the rooms branch. (Chosen by Chris.)** Merge it, extend its
  D1 store with updates, answers and labels, turn the trial's layout logic into
  one shared module that draws both the client room and the Rooms tool preview.
  Keeps tested access/storage work; preview cannot drift. Cost: settling the
  merge conflicts first; the three-column room page is deleted.
- **B. Start the deck fresh on this branch** against a sample data file, wire
  it to D1 later. Clickable sooner, but access and storage get redone or
  patched in, preview and client page can drift, and private material has no
  proper home meanwhile.
- **Dropped: rooms in the page builder / Sanity.** The dataset is public-read.

Chris also chose: the deck **replaces** the three-column page entirely (pitch
and closed views included).

## The design

### 1. Words a client sees

All client-facing text is either Chris's writing or a **label** with a plain
default. Defaults (keys in brackets):

| Where | Default |
|---|---|
| Open questions heading [questionsOne / questionsMany] | A question for you / Questions for you |
| Answer buttons [yes / no] | Yes / No |
| After answering [youSaid] / undo [change] | You said yes. / Change |
| Out-of-scope request heading [youAsked] | You asked |
| Chris's reply prefix (part of his text) | My answer: … |
| Settled decisions heading [agreed] | Already agreed |
| Progress heading [whereWeAre] / [stepOf] | Where we are / Step 2 of 7 |
| Progress marks [done / now] | Done / Now |
| Next panel heading [next] | What happens next |
| Strip: waiting count [waiting] / none [nothingNeeded] | 1 question for you / Nothing needed from you |
| Strip: picks [youPicked] | You picked 2 |
| Under a set [tapToEnlarge] | Tap one to see it bigger. |
| Update name [update] / end [endOf] | Update 2 / End of update 2 |
| Video caption suffix [startHere] | Start here. |
| Sketch viewer [pick / picked / youPickedThis] | Pick / Picked / you picked this |
| Phone menu [menu / close] | Menu / Close |

Default phase names for the *Brand identity* template: **Moodboard &
discovery, Rough sketches, Choosing a direction, First designs, Refining,
Final artwork, Delivery** (replacing Directions / Preliminary / Refinement /
Vector / Handoff in the seed).

**Rewriting:** a room stores label overrides (`labels_json`, key → text);
missing keys fall back to the defaults above. Templates may also carry label
defaults. Phase names are already per room (`room_phases.name`). Counts use
`{n}` in the text ("{n} questions for you"); singular and plural are separate
keys where English needs it.

### 2. Data additions (D1)

On top of `db/rooms.sql` from the rooms branch:

- **`room_updates`**: `id`, `room_id`, `phase_id`, `number` (1, 2, 3… per room,
  never reused), `status` (`draft` | `published`), `published_at`, `date_label`
  (the date shown, e.g. "Dec 4"; defaults from `published_at`), `words`
  (Chris's paragraphs, plain text, blank line between paragraphs), `next`
  (text), `loom_item_id` (optional, a `loom` item), `quote_note_id` (optional,
  a note to feature as the client quote), `set_source` (`items` | `board`: the
  update's sketch set is its own items or the Are.na board), `settings_json`
  (see §4), `layout_json` (seeds and locks, see §3), `created_at`.
- **`room_items`**: add `update_id` (nullable; items still belong to a phase
  too), `width`, `height` (pixels of the client version, written at upload; the
  layout needs real proportions).
- **`room_notes`**: add `update_id` (nullable: which update shows it),
  `is_question` (0/1), `answer` (`yes` | `no` | null), `answered_by_person_id`,
  `answered_at`. A decision with `is_question = 1` shows as a question with Yes
  / No; one with `is_question = 0` shows under "Already agreed" once
  `confirmed`, as today. Change requests (`kind = 'change_request'`) show under
  "You asked" with `scope_note` as Chris's answer.
- **`rooms`**: add `labels_json` (default `'{}'`) and `deck_json` (room-wide
  settings, §4).
- **`room_templates`**: add `labels_json`; re-seed Brand identity's phase
  names as in §1.

Answering *(Claude's call)*: any invited person can answer. They can change
their answer (the "Change" link) until Chris marks the note addressed or
confirmed, after which it is locked like a confirmed decision. Every answer and
change emails Chris (rooms spec email rules). The ledger keeps who answered and
when; a change overwrites the answer but the email trail keeps history.

`roomView()` (`src/lib/rooms/view.ts`) gains `updates[]` (published only, each
with its items, notes, quote, settings and layout), `labels` (merged), and
`deck` settings. It still whitelists fields: no R2 keys, tokens or emails.

### 3. The shared layout module

New `src/lib/rooms/deck/`, plain TypeScript, no DOM, used by the client page
and the Rooms tool:

- `compose(update, room, picks, settings, layout) → Page[]`: the desktop
  dealer, ported from the trial (`compose`, `split`, `need`, `setFit`,
  `cluster`). Pure and deterministic for a given seed.
- `phoneOrder(update, room, settings, seed) → Block[]`: the phone sequence.
- `renderPages(pages, ctx) → string` and `renderPhone(blocks, ctx) → string`:
  HTML strings with the room stylesheet's classes. `ctx` holds labels, picks,
  answers and the URL base for images.
- `cluster(items, w, h, gap) → positions`: the cluster packer. This is the
  interface offered to the separate cluster/gather work ("pieces with
  proportions plus a box returns positions"); if that work lands first and
  meets the interface, it replaces this one.

Styles: one `src/styles/room.css` (replacing the rooms branch's), used by the
client page and loaded into the Rooms tool's preview iframe.

**The desktop frame** (from the trial): 62 × 35 units, `--u = 100cqw / 62`,
2-unit margins. The strip sits at the top (y = 1). The field below is 58 × 28
units in three module rows (tops at 5, 15, 25; 8 high; 2-unit gutters).
Columns follow the site's lattices: **Six** (six 8-unit columns) and **Rail**
(a narrow first track that only ever acts as a hanging margin for what starts
in the second). Regions are cut guillotine-style on module lines.

**Pieces:** cover, words, video, sketch set, quote, media row, decisions
(questions / you asked / already agreed), progress (where we are), next. Each
piece states what region it needs and refuses one that would leave it sparse
(trial thresholds). A **sketch set** fills its regions as lattice cells (1, 2
or 3 per column, 4:3 cells, sketch contained) or as a cluster; a set may spill
across pages; where it ends it must fill at least 55% of its region. Up to 4
pieces share a page with the set; pieces after the set share only the page
where it ends. A **media row** of 1–4 slots (or bleed, edge to edge under the
strip) follows the set; it shows the client's picks first, then the next
items.

**Seeds and control:** each page has a key (`<update>:<page index>`) and a
seed. **Deal** reseeds every unlocked page of the update; **Reshape** reseeds
one page and re-flows the pages after it; **Lock** keeps a page's seed through
Deal. `layout_json` stores `{seed, pages: {key: seed}, locks: [key]}` so the
client sees what Chris published.

**The strip** on every desktop page: company · phases (those with an update
are links to it) · "You picked N" · "Update N · page i of n" (opens the
contact sheet: every page of every update as thumbnails) · the waiting count
(jumps to the questions). Tapping a sketch opens it large with Pick and
previous / next.

**Desktop reading (Chris):** pages are stacked **downward** and scrolled, no
sideways paging, so the deck can later be printed or exported one page per
sheet. Each page keeps its own strip. Pages run oldest update to newest; the
client lands at the first page of the newest update *(Claude's call)*, and
earlier updates are reachable from the strip and the contact sheet. Arrow keys
are not needed for paging; in the sketch viewer they flip sketches.

**Picks are per person:** "You picked N", the highlighted numbers and the
media row's order all use the picks of the person viewing. Chris sees
everyone's picks in the Rooms tool (as the rooms branch does).

### 4. The phone

Its own grid, not a shrunken slide: a 28-unit field plus 2-unit margins (32
wide), `--u = 100cqw / 32`, in 2 or 3 columns with 2-unit gutters; body about
15 px, headings at 2 units, display at 4.

- **One scroll per room**, newest update first, each update ending "End of
  update N". No pages.
- **Sticky strip:** company, "Step 2 of 7: Rough sketches", the waiting count
  (jumps to the question), **Menu** (every phase; those with an update jump to
  it; the waiting count again). No rule under it.
- **Update order:** cover (navy or ink, full width, display title, the date,
  Chris's words) → video (full width or beside its caption, dealt) → sketch set
  → quote → media row (side by side or stacked, dealt) → questions → you asked
  → already agreed → where we are and what happens next (order dealt).
- **Sketch sets in full:** up to 6 → 2 across, up to 30 → 3 across, more → 4
  across; or clusters of about 15 each so a 100-sketch round stays readable.
  Tap one: full-screen viewer with Pick and previous / next.
- The phone seed is per update (`p<update>`), stored in `layout_json` too, so
  Chris's redeal applies to phones as well.
- Breakpoint: below 700 px wide the room renders the phone view; above, the
  deck. *(Claude's call; tablets in portrait get the phone view.)*

### 5. Settings Chris can steer

Room-wide (`rooms.deck_json`), overridable per update (`settings_json`):

- **Lattice (Chris):** Six / Rail, chosen per room; new rooms start on Six.
- **Type (Chris):** display (default: covers and section starts use display
  titles), two sizes, or **one size** (a single type size throughout, for
  Chris to experiment with; scale then comes only from colour blocks, space
  and weight). *(Claude's reading of "a one font solution": one type size, in
  line with the site's one-size rule; if Chris meant one typeface, the site
  already uses one family for headings and could use it for body too.)*
- **Inside a set:** dealt / grid / cluster.
- **Media row:** off / 1 / 2 / 3 / 4 / bleed.

Rules (hairlines) are **off**, fixed; the trial's toggle is not carried over.
The trial's "Lines" overlay (baseline guides) is a Rooms-tool-only view aid.

### 6. Pitch, closed, off

- **Pitch:** one cover (company, Chris's intro) and a portfolio set: the
  referenced portfolio projects as a sketch-style set (each project's lead
  image, contained), tapping through to the project. No questions, no
  progress.
- **Closed:** every published update stays, read-only: no Pick, no Yes / No,
  no video, no moodboard (rooms spec). A **Files** piece (the handoff list and
  "download all") leads the room.
- **Off:** unchanged ("this room is closed").
- **Files and the review ask** at Delivery are pieces too: `files` (list of
  final files with download links) and `ask` (the review link and referral
  form from the rooms spec), placed by the dealer like any other piece when the
  room has them. Their look gets a mockup round first.
- **What's included** (the rooms spec's scope block) appears in the desktop
  contact sheet and the phone Menu, not on every update.

### 7. Writing an update in the Rooms tool

In the room editor (Studio, behind Cloudflare Access), a **New update** button
opens a composer:

1. Pick the phase (defaults to current); date label.
2. Write the words and "what happens next".
3. Drop in sketches (existing multi-upload: numbered, downsized, watermarked;
   now also records width and height) or choose "use the moodboard" as the
   set; paste a Loom.
4. Choose a client quote from the room's notes (optional).
5. Add questions (Yes / No) and pick which agreed decisions and change requests
   show in this update.
6. **Preview** beside the form: desktop pages (stacked, as the client scrolls them) and a
   phone column, drawn by `src/lib/rooms/deck/` in an iframe with
   `room.css`. Deal, per-page Reshape and Lock, the §5 settings, and a "show
   as client with N picks" toggle.
7. **Publish** (status → published; the room shows it). Editing a published
   update re-publishes in place; its layout stays unless Chris redeals.

Labels and phase names are edited in the room editor ("Words" panel), with the
defaults shown as placeholders. Tool UI follows Chris's Studio style (hard
edges, 1px boxes, opaque 1px selection, compact).

### 8. Order of work *(Claude's call)*

Three stages, each usable on its own and each ending green in CI:

1. **Merge and data.** Merge `claude/lucid-cannon-67gz2e` into
   `claude/kind-sagan-v7eu9n`, settle conflicts, keep its tests green. Add §2's
   tables and columns, the label defaults and merge, `roomView` additions, and
   the admin endpoints to create / edit / publish updates and answer
   questions. Demo room data rewritten in plain language as updates.
2. **The client room.** `src/lib/rooms/deck/` with unit tests (node), new
   `room.css`, the room page rendering deck / phone / pitch / closed, Yes / No
   and Pick wired to the client endpoints, the three-column page deleted.
   Three-engine Playwright checks (no overlap between pieces, no sketch
   cropped, phone has no sideways scroll, strip stays put). Mockup round with
   Chris for the Files and review-ask pieces before they are built.
   *Mockup sent 8 Dec (private canvas, three desktop and three phone arrangements);
   until Chris picks one, the plain heading-and-links pieces ship.*
3. **The composer.** The Rooms tool's New update flow and live preview,
   labels editor.
   *Mockup sent 8 Dec (private canvas: form beside, stacked, or tabbed, plus the
   Words panel); stage 3 builds the arrangement Chris picks.*

## Decided by Chris (8 Dec)

- Build on the rooms branch (approach A); the deck replaces the three-column
  page, pitch and closed included.
- Plain-language defaults and phase names as in §1; everything rewritable per
  room.
- Hairlines off.
- Display titles by default, with a one-size option to experiment with.
- Lattice chosen per room, Six by default.
- Desktop pages scroll downward, so the deck can be printed or exported later.

## Later (not in these stages)

- **Print / PDF export:** one desktop page per landscape sheet via a print
  stylesheet. The downward stack of fixed-ratio pages is chosen to make this a
  small addition.

## Left to the builder

- Migration file layout and the D1 changes as SQL.
- How the composer's preview iframe receives data (postMessage or srcdoc).
- Exact text-height estimates (the trial's character-width model, 0.455 em at
  body size, is a starting point; measuring in the browser after render and
  reshaping on overflow is acceptable as long as preview and client agree).
- Image sizes requested per cell (`/files/<n>?w=` variants or the stored
  client version only), within the Functions request budget.
- Keyboard and screen-reader details beyond: every tappable thing is a button
  or link with a label, the viewer is a dialog, arrow keys flip.
