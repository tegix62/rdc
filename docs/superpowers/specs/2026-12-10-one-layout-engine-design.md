# One layout engine: blog, rooms and the page builder (phase 2)

Status: approved by Chris, 2026-12-10 ("Let's go"). Pilot page for the page-builder Layout block: a blog post.

## Where we are (phase 1, done 8 Dec)

`docs/superpowers/specs/2026-12-08-room-decks-blocks-design.md` section 0 and
`docs/superpowers/plans/2026-12-08-shared-layout-foundation.md` made one **foundation**: the deck takes its lattices
from `src/lib/layout/lattices.ts` (Six, Rail, Gerstner, Chris's own), converts pages to layout `Box`es
(`deck/boxes.ts`) so `edit.ts` works on them, and shares baseline and type. Chris approved keeping **the two dealers
separate** then, because published rooms are stored as seeds. Today `compose.ts` (718 lines, `rng` in `grid.ts`) and
`deal.ts` (271 lines, `mulberry32`) still share no code. Chris has now decided to **combine them** (10 Dec). This
document is phase 2 and supersedes that one decision.

## Intent

The site has two layout dealers that were meant to be one. The blog's (`src/lib/layout`, the Layouts tool) and the
rooms deck's (`src/lib/rooms/deck`, the Rooms tool) share lattices and nothing else. The rooms deck has since grown
things the blog engine lacks. Chris wants those on the whole site, not only in client rooms, and wants one engine
underneath. He prefers the Layouts tool's menu feel (labelled rows of small buttons, count steppers, a Loose slider,
a Deal button) to the rooms form.

## Decided by Chris

- One engine (approach 1), not a wrapper and not a feature-by-feature port. This reverses the 8 Dec "dealers stay
  separate" decision, knowingly.
- The shared tool follows the Layouts tool's menu feel.
- Formats are named by aspect ratio: 16:9 and 3:2 (plus Phone).
- Dragging a box feels the same everywhere (15 Dec): room hand pages edit with `src/lib/layout/edit.ts`, not a port of
  it. Whole units; both edges on lines when they can be; a blocked drag stops at the edge; a picture's corner keeps
  its shape; minimum text 8 units wide, pictures 4, any box 3 tall; text never over text; pictures (image, video, a
  set) over anything, marked off. Only the page differs: a room passes its module rows and its field's bottom.

## Goals

1. One model of a page, one dealer, one renderer, used by blog posts, rooms and the page builder.
2. Everything the rooms deck can do is available to any page: set fillers (grid, cluster, gather, gather with a lead
   left or right), Shuffle / Try another / Keep this layout, hand-edited boxes, screen-fit pages in two formats, a
   separate phone order, click a piece to find its block.
3. The blog's strengths stay: Gerstner and custom lattices, baselines, text flowing through columns (postFlow), pins,
   layouts saved to Sanity as plain box lists with no assets.
4. Nothing already live changes by accident: every golden that exists today still passes, unchanged, after each step.

## Non-goals

- Rewriting the client room's controller, the phone view or the room data model.
- Putting any client material in Sanity (saved layouts stay asset-free).
- New visual design for blog posts or rooms in this project.

## What is the same and what differs

| | Blog engine | Rooms deck |
|---|---|---|
| Unit | box `{kind,x,y,w,h}` on a lattice, units | placed piece `{kind,R,fit}` on module rows, units |
| Content | head / text / image / video / sketches counts | typed blocks (words, set, video, quote, questions...) |
| Dealing | `deal.ts`, seeded, Loose 0..1 | `compose.ts`, seeded per page, regions on 3 module rows |
| Sets | a "sketches" box of tiles | grid, cluster, gather, gather + lead |
| Editing | boxes drag and resize, lock, frames | hand pages (boxes), Shuffle, Try another, Keep |
| Shape | one lattice, `frames` for other widths | two formats (16:9, 3:2), phone order |
| Saved | `Layout` v1 in Sanity | `Layout` in D1 per update |

The two models overlap more than they look. A blog box is a hand-box; a blog frame is a format; `locked` is Keep; a
sketches box is a set.

## Approaches considered

1. **One engine (chosen).** Move the rooms pieces into `src/lib/layout`; rooms, blog and the page builder all use it.
   Cleanest; the largest change.
2. Wrap the rooms deck for the page builder. Fast; the two dealers stay duplicated. Rejected: it is the situation we
   are already in.
3. Port feature by feature into the blog engine. Incremental; ends with two engines anyway if the rooms deck is never
   rebased. Used here only as the order of work.

## Two dealing strategies (10 Dec, after reading both dealers)

`deal.ts` is a skyline packer (pieces settle at the lowest free spot on a column lattice); `compose.ts` is a guillotine
splitter (it cuts three module rows into regions and fits typed blocks in them). They are different algorithms; a
single dealer would change every sent room. So "one engine" means one **page model**, one **steering and hand-editing
layer**, one **tool**, and two dealing strategies behind them: **flow** (the skyline packer, for posts and tall pages)
and **screen** (the splitter, for 16:9 / 3:2 pages and rooms). Any page can name a strategy; neither dealer's output
changes. This replaces step 5's "dealers merged" and the `legacy` path: step 5 becomes "rooms use the shared page
model and steering", with goldens unchanged.

## Posts get both (Chris, 10 Dec: "Both")

- **Sets in posts** (plan 2b): a sketches box in a post layout takes a run of the post's pictures and draws them as a
  grid, cluster or gather at their real shapes.
- **Screen pages in a post: decided against (Chris, 10 Dec).** Posts are a vertical reading experience and keep the
  flow strategy; Rooms use the screen differently on purpose, for presentation. The two differ here deliberately. No
  `pageBreak` item and no `format` on a post layout. The shared model and steering are common; the page shape is not.

## Design

### The shared model

`Page` = a format, a list of placed pieces, each `{kind, block?, box (units), fit}`. A `Layout` (saved) = the lattice,
a seed, the formats' frames, locks, hand pages. The blog's `Layout` v1 stays readable: it is read as one page of one
format. A `v: 2` adds pages, formats, blocks and phone order. Saved v1 layouts are never rewritten unless re-saved.

### What moves into `src/lib/layout`

In this order, each step shipping alone, goldens identical after each:

1. **Set fillers**: `gatherSet`, `cluster`, grid cells, the lead variants, with their tests. The blog's sketches box
   and image runs use them.
2. **Formats**: the `FORMATS` table (16:9 = 62 x 35, 3:2 = 62 x 41), `stretchY`, screen-fit CSS. The blog's `frames`
   become formats; widths in `frames` stay as a separate, older mechanism until migrated.
3. **Steering**: seeded per-page deal, Shuffle, Try another (retried until it changes what shows), Keep, hand pages.
   Blog `locked` boxes and rooms Keep become the same lock.
4. **Blocks and phone order**: a block list drives both. The blog's body items are blocks.
5. **Dealers merged**: `compose.ts` calls the shared engine instead of its own copies. The 152 deck goldens and 120
   layout goldens must pass unchanged; any difference is a bug in the port. Published rooms are stored as seeds, so
   if the merged dealer cannot reproduce them exactly, the old dealing is kept as a frozen `legacy` path used only to
   replay rooms already sent, and new updates use the merged dealer. Which of the two applies is decided in this
   step from what the goldens show, and recorded in the plan's ledger.
6. **Page builder**: a "Layout" block in Sections that renders a page from a saved layout and Sanity content.

### The tool

One Layouts tool, in the Layouts tool's menu feel:

- A control strip of labelled rows: Pieces (count steppers), Lattice, Format (16:9 / 3:2 / Phone), Sets (dealt, grid,
  cluster, gather, gather left, gather right), Text amount, Loose slider, Deal.
- Under it, the page canvas with the thumbnail rail (drag to reorder; click a thumbnail or a piece to find its block).
- The block list with one "+ Add" menu sits beside the canvas for content that has content (rooms, page builder).
  Pure-layout work (the blog today) has no block list.
- The Rooms tool keeps its own shell (updates, people, sending) but its Composer is this tool's strip and canvas.

### Content

Layouts hold boxes and counts, never content or assets. A page binds content by block, as rooms do now and as the
blog does with pins. Rooms content stays in D1; blog and page-builder content stays in Sanity.

## Risks

- **Port drift.** The rooms dealer is deterministic and golden-tested; a port that changes one placement changes a
  client's room. Mitigation: goldens before and after every step; no step merges red.
- **Two meanings of "frame".** The blog's `frames` are width variants of one layout; rooms formats are different
  shapes. They are unified in step 2 only if the blog's CSS export can express both; otherwise formats are added and
  `frames` stay.
- **Size.** Six steps, each a PR. Rooms is live and in use; no step touches client-facing output until step 5, and
  step 5 must be a no-op on goldens.
- **Tool UI churn.** Rooms' Composer was rebuilt twice this week. The control strip replaces its toolbar, not its
  block list or tray.

## Left to the builder

File layout of the shared engine, names of functions, how v2 serialises, test fixtures, the exact order of rows in
the control strip.
