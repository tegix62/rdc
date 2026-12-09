# Room decks: blocks, running order and hand-made pages — design

Status: draft for Chris's review; his answers on the shared foundation folded in. 8 December 2026.

Revises `docs/superpowers/specs/2026-12-08-room-decks-design.md` ("the deck
spec"). It replaces that spec's **§1 rewriting model**, the **piece order in
§3**, and **§7 (the composer)**. Everything else there (data for updates,
questions and answers, the deck frame and lattices, seeds, the phone grid,
settings, pitch / closed / off, privacy) still holds.

## Intent

Chris saw the composer mockup (8 Dec). He picked arrangement A (form left,
preview right) for the composer, since it is only for him. He rejected the
Words panel's model: a fixed list of about 48 labels, each a fill-in-the-blank,
is "madlibs" and risky. What he asked for, in his words:

- "A modular thing with some proposed things to say, but then I'd have control
  over what's said, how many things there are, how many phases there are."
- Control over "the information shown and the pacing" of a client's room.
- "Everything" is modular, buttons included.
- Running order both per room and per update.
- "The dealing is very helpful but I also do need to have full control over
  every page while ALSO being able to have very fast reliable setups for when I
  don't want to craft every page."

## Goals

1. A client's update is a **running order of blocks** that Chris chooses: which
   blocks, how many, in what order. The deck and the phone follow it.
2. Every piece of wording the client reads is **Chris's choice**, started from
   **suggested wording** that he can pick or replace. Nothing reads as a
   template with blanks.
3. A room has **as many phases as Chris wants**, named as he wants.
4. Any desktop page can be **taken over** and laid out by hand; the rest keep
   being dealt around it.
5. **Setups** make the fast path one click and predictable.

## Non-goals

- Hand-laying out the **phone**. The phone follows the running order and its
  own dealing (deck spec §4), including blocks that sit on hand pages on
  desktop; hand pages are desktop only.
- Free placement off the lattice by default (the Free toggle exists, as in the
  Layouts tool, but snapping is the default).
- Scoring or ranking layouts (layout tool rule).
- Rich text formatting inside blocks beyond paragraphs.

## Anti-goals

- A wall of fields to fill before an update can go out. The fast path must stay
  "pick a setup, write the words, drop sketches, publish".
- Hand pages that look right in the tool and wrong for the client. Preview and
  client are drawn by the same code (deck spec), and a hand page that overflows
  cannot be published.
- Text the client reads that Chris did not see in the preview.

## Constraints

- Everything in the deck spec's Constraints, plus Chris's visual rules: no AI
  hand in visual design, placeholders plainly placeholders, a mockup round for
  anything visual not yet seen.
- Private room content stays in D1 / R2 behind Access; setups and suggested
  wording that live in templates hold no client material.
- Client copy stays "dummy simple" (plain words, questions as questions).

## Approaches

1. **Dealt by default; any page can be taken over by hand; setups for speed.**
   *Chosen by Chris.* Gives full control of a page where wanted without giving
   up dealing elsewhere. Costs the most: hand editing has to come to the room
   deck.
2. **Each update is all dealt or all hand-made.** Simpler, but loses the mix of
   five dealt pages and one crafted page.
3. **Rules instead of hands** (own page, minimum size, keep beside). Fast, but
   never full control of a page.

## The design

### 0. One foundation for both engines

*Decided by Chris (8 Dec):* the Layouts tool (posts, the site) and the room
deck are **sibling functions of the site** and share one foundation, because it
has future promise (more grid systems in both, room pages becoming case
studies, post layouts as room setups, one print / PDF path).

- **Shared:** lattices (built-in and Chris's own, from `src/lib/layout/`), the
  box format and hand-editing rules (`edit.ts`), type and baseline rules.
- **Not shared:** the two dealers. The Layouts tool's dealer (abstract boxes on
  a growing page) and the deck's (real content into fixed 62 × 35 pages, sets
  spilling across pages) stay separate, each with **its own random number
  generator**: published updates are stored as seeds, so a changed generator
  would silently re-deal every client's room.
- **Controls stay as they are.** Chris likes each tool's buttons as set up for
  its own use. Each tool keeps its own controls; only what is underneath is
  shared. Where the same word means different things (Lock in the Layouts tool
  holds a box; Lock in a room holds a page's seed) the reconciling is a naming
  question for Chris, raised with the mockups, not a change to either.
- **Gate: nothing changes by accident.** Before the move, record what both
  engines draw today (every page of the demo rooms and stress rooms, a spread of
  seeds on each lattice, the Layouts tool's dealt layouts). After the move they
  must come out identical. Six and Rail already have the same numbers in both
  (Rail: 4, 12, 8, 8, 8, 8).
- **Deliberate changes are judged by Chris.** Any step that makes layouts
  worse is reverted or its rule adjusted, judged by Chris by eye (nothing
  scores layouts).
- **Whole baselines in every room (decided 8 Dec).** Rooms follow the
  whole-baseline rule posts follow: every line of text sits on a half-unit
  baseline. Chris saw before / after pages and chose it for all rooms, not as
  an option; no room had been made yet, so nothing published moves. Text only
  ever moves down to its next baseline, so the text-height estimates count
  that drop and dealt pages still never spill. Sketches, video and boxes keep
  their places. Goldens are recorded afresh for this change on purpose.
- **Gerstner.** The lattice called "Mobile" in the Layouts tool is renamed
  **Gerstner** (after Karl Gerstner) wherever Chris sees it; its stored id stays
  `mobile` so kept layouts still load. Rooms can use it once the deck's dealer
  learns lattices beyond its three-row field. Its 58-unit squares do not fit the
  deck's 28-unit-high field as they are; how it maps onto a room page is
  settled with Chris in a trial when that step comes.


### 0a. Gather as a way to fill a set

*Decided by Chris (8 Dec):* the page builder's gather (`src/lib/gather.ts`)
becomes a fourth choice for **Inside a set**: dealt / grid / cluster /
**gather**. It is a new choice, not a replacement for the cluster, so published
rooms keep what they have, and **dealt** never picks it (the goldens stay
identical). A gathered set is the gather's rows at rest: every row runs the
full width, every sketch at its own shape, never cropped. On a desktop page the
set fills its region with as many sketches as fit; the rest continue on the
next page as sets already do. On the phone the same rows run the column width.

### 1. Blocks

A **block** is one thing the client sees in an update, with its own wording.
Block types (the deck spec's pieces, plus two):

| Type | What it shows | Its wording |
|---|---|---|
| cover | company, update title, date, opening words | title format |
| words | Chris's paragraphs | heading (optional) |
| note | *new:* a heading and text, any number per update | heading, text |
| video | the Loom | caption |
| set | sketches or the moodboard | tap hint |
| quote | a client note | — |
| media row | 1–4 pieces or bleed | — |
| questions | Yes / No questions | heading (one / more), yes, no, after yes, after no, change |
| asked | change requests and Chris's answers | heading, answer prefix |
| agreed | settled decisions | heading |
| progress | where we are | heading, step format, done, now |
| next | what happens next | heading |
| files | handoff files (closed rooms) | heading, download all |
| ask | review and referral | heading, review, refer |
| new page | *new:* forces the next block onto a new page | — |

A block stores `{id, type, words: {field: text}, opts}`. Chris's content for an
update (its paragraphs, next line, questions, chosen notes) stays where the deck
spec put it; blocks say **where and how** it appears, and in which words.

**Chrome words** (the strip, sketch viewer, phone menu: Menu, Close, Pick,
Picked, page count, waiting count, "You picked {n}", "Update {n}", "End of
update {n}") are not in the running order. They are one group of fields per
room, edited the same way as block wording (suggestions or own text).

### 2. Suggested wording

Every wording field has a short list of **suggestions** and a current text.
In the tool a field shows its text; a menu beside it lists the suggestions;
Chris picks one or types his own. A typed wording can be saved back as a
suggestion in the room's template.

The template ships with the deck spec's §1 defaults as the first suggestion
for each field, plus two or three alternatives. *Claude drafts the
alternatives in plain words; the plan lists them and Chris approves or edits
the list before it is seeded.*

Counts keep `{n}` / `{total}`, shown in the tool as named chips ("number",
"total"), not braces.

### 3. Running order: room and update

- **Room default:** `rooms.order_json`, a list of blocks. New rooms copy it
  from the template.
- **Update:** `room_updates.blocks_json`. A new update starts as a copy of a
  **setup** (§5); the room default is always offered as one. Changes to an
  update's blocks stay with that update unless Chris chooses "Make this the
  room's order".
- Editing (composer form column): add a block (type menu), remove, drag to
  reorder, open a block to edit its wording and options.
- Blocks with nothing to show are skipped quietly (a questions block with no
  questions, a set with no sketches); the tool marks them "empty, not shown".
- **Pacing without hand pages:** the **new page** block and per-block "own
  page" switch. Where neither is set the dealer packs as now.

The dealer (`compose`) takes its piece order from the running order instead of
the fixed order in code. Layout rules inside a page are unchanged.

### 4. Hand-made pages

- **Take over** on any desktop page in the preview freezes it as dealt and
  turns its pieces into boxes Chris can move and resize, with the Layouts
  tool's rules: dragging the middle moves (position snaps, size kept); dragging
  an edge resizes (that edge snaps); text never overlaps text; pictures may
  overlap and are marked; one **Free** toggle turns snapping off for the page.
  Snapping is to the deck frame: the lattice columns (Six / Rail) and the
  module rows and baseline from the deck spec §3. Reuse `src/lib/layout/edit.ts`
  where its rules fit the 62 × 35 frame.
- A hand page holds boxes, each showing **one block or part of one** (a range
  of paragraphs, a range of sketches). Chris can pull a block onto the page
  from the running order, push one off, or leave space empty.
- **Give back** returns the page to dealing.
- **Where it sits:** a hand page has a stable key (`h<id>`), not a page index.
  It sits after a named block of the running order (`after`, or the start),
  so it moves with that block when Chris reorders. Blocks (or parts) on hand pages are left out of the dealt flow; dealt
  pages before and after keep dealing, and Deal / Reshape / Lock act only on
  dealt pages.
- **Too much, too little (decided 8 Dec).** Nothing blocks Publish. Text
  that does not fit its box keeps going: the rest continues on a page right
  after, dealt like any other page, and the tool marks the box "continues".
  Sketches that do not fit continue the same way (the box shows the first
  ones). A text box taller than its text shrinks to the text, to the baseline
  below its last line. Dealt pages already work this way: words split across
  pages and sets continue.
- Stored in `layout_json.hand: {key: {after, boxes: [{block, part?, x, y, w,
  h}]}}`, in deck units.
- The client page renders hand pages with the same renderer as dealt pages.

### 5. Setups

A **setup** is a named starting point: a running order, optionally with
hand-made pages. Examples Chris named the need for: a quick round he does not
want to craft. Setups live in the template (`room_templates.setups_json`) so
every room of that template has them; a room can also keep its own.

- **New update** asks for a setup (room default first), then opens the
  composer filled from it.
- **Save as setup** from an update saves its running order (and, if chosen, its
  hand pages, with content stripped to positions) to the template.
- Reliable: a setup with no hand pages deals the same way for the same seed;
  hand pages in a setup keep their boxes, filled with the new update's content
  and what does not fit continues on a following page.

### 6. Phases

Phases stay per room (`room_phases`, already any number). The room's Words
panel gains add, remove and reorder. A phase with updates or items cannot be
removed (the tool says why). Progress and the strip count whatever phases the
room has. Templates carry their own phase list (Brand identity keeps the seven
names of the deck spec §1 as its default).

### 7. The composer (arrangement A)

Left column (400 px): update header (phase, date), then the **running order**
as a list of blocks, each opening in place to show its content fields and
wording. Right: the preview (desktop pages stacked, phone column), the
§5-deck-spec settings, Deal, Reshape, Lock, Lines, Take over / Give back on the
selected page, and "show as client with N picks". Publish at the foot of the
form, heavy bottom edge (Chris's rule). Drafts save on blur; published updates
wait for "Publish changes".

The room's **Words panel** becomes: room running order, chrome words, phases,
setups, look.

**Mockup round first:** the block list (form column) and hand-page editing in
the preview are new to Chris and get a mockup before they are built.

### 8. Data additions (D1)

- `rooms.order_json` (default from template).
- `room_templates.order_json`, `setups_json`, `suggestions_json` (field →
  list).
- `room_updates.blocks_json`, filled when the update is created and kept at
  publish, so a later change to the room's order never changes what a client
  already sees.
- `layout_json` gains `hand`.
- `labels_json` stays for chrome words and as the fallback for block wording
  until blocks carry their own; existing labels migrate into block wording.

`roomView()` adds the resolved blocks per update and the chrome words; it
still whitelists fields.

### 9. Order of work *(Claude's call)*

Stage 3's done parts stay (preview route, Deal / Reshape / Lock helpers, image
sizes). The rest becomes:

- **3·0. Shared foundation.** Record both engines' output, move the deck onto
  the shared lattices and box format, prove identical output, rename Mobile to
  Gerstner. Then the baseline step: every room onto whole baselines (Chris
  chose it from before / after pages, 8 Dec).

- **3a. Blocks and running order.** Block model, suggestions, chrome words,
  room and update running order, new page / own page, the dealer following the
  order, phases add / remove, setups without hand pages, composer A with the
  block list (after its mockup round), Words panel.
- **3b. Hand-made pages.** Take over / Give back, box editing on the deck
  frame, hand pages in the sequence and in setups, overflow continues on a following page
  (after its mockup round).

Each ends green in CI with three-engine browser checks, as the deck spec's
stages.

## Left to the builder

- Block ids (short random strings are fine) and the exact JSON shapes.
- Whether `edit.ts` is reused directly or its rules are ported to deck units.
- How suggestions are stored per field (one map per template is fine).
- Migration of existing `labels_json` into block wording.
