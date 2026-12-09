# Layout tool: compose form and layout, build the site from it

Status: revised after the Stage 0 trials, for Chris's approval. 6 December 2026.
See also `2026-12-06-gerstner-twen-grid-notes.md` (research on the lattices).
Reference images Chris supplied: `layout-references/` (with a README saying what each is).

## Intent

Chris wants an instrument for making layout himself: the range from Eric
Timothy Carlson (loose, overlapping, collage-like) to the Fleckhaus/Hopkins
and Vignelli school of deep grid systems, and a disciplined grid he can break on
purpose. Describing layouts in words and sketching grids over screenshots loses
something each round. Webflow was considered and rejected as a model: it is
boxes, classes and properties, which does not help him find form or
composition.

The sharper need, found late in the design conversation: Chris cannot yet
sketch the room layout himself, and neither can a chat imagine it for him. The
problem is *finding* a layout, not producing a known one. So the tool is an
exploration instrument first and a grid editor second. As he put it, if it is
only a grid editor he would probably not use it.

It complements the site as it is. It is the tool he reaches for when he wants
to break rules or try something, not the default way pages get made. If it
works he will rely on it heavily.

**No AI hand in the design.** The visual decisions are Chris's. The build
delivers the instrument, the plumbing and the bridge to the live site. Anywhere a
visual default is needed it uses the site's existing styles or is plainly a
placeholder.

## Goals

1. A Studio tool where Chris composes a layout on a canvas, using lattices he
   defines, with text and image boxes snapped to them or placed freely.
2. A layout is optional per surface. With none attached, the surface renders
   exactly as it does today.
3. What the canvas shows is what the site renders (one shared renderer).
4. Layouts survive real content: some regions grow, set per region.
5. Narrower widths start from plain rules and Chris recomposes any breakpoint
   wherever he cares. Breakpoints are his to set (a laptop or Surface Pro width
   differs from a desktop's and from a phone's, and he sees that in the browser).
6. Help him find a layout he cannot yet draw: a loop of deal, react, pin what
   works, deal again, on the room's real content (see "Exploration").
7. First proof: Chris finds and settles the client-room layout with it.
8. Before the full build, a throwaway trial decides go or no-go (see
   "Stage 0"). It has run, and passed (below).
9. **Success marker (Chris):** given only text, or text and images, the dealer
   produces convincing layouts inspired by real reference pages (Twen/Hopkins
   grid diagrams, newspaper grids, an InDesign spread, the NYT front): not copies,
   but showing a keen understanding of the typographic grid. If that holds, the
   other elements will too.

## Non-goals (first version)

Circles, diagonals and other non-orthogonal lattices; rotation and tilt; plain
shapes; uploaded cutouts; text threaded between boxes and text run into shapes;
non-rectangular images; case studies, the page builder and the portfolio gather;
reformatting existing pages. All stay possible later (see "Later").

## Anti-goals (failure even if it works)

- The tool or its defaults proposing visuals, filling layouts in or "improving"
  compositions.
- Private client material in the public Sanity dataset or a public bucket.
- A canvas that drifts from the site (preview is not the page).
- Guides, lattices or any tool chrome reaching a visitor.
- A tool that is only a grid editor.
- The tool scoring, ranking or choosing layouts. It deals and shows facts; Chris
  does all the judging.
- Chris needing to edit code or describe positions in words to get a layout.
- A look that departs from Chris's interface taste: hard edges, 1px rules and
  boxes, opaque 1px selection or inverted fill, compact, no rounded pills,
  nothing "with gaps", and **no transparency anywhere** (solid ink and flat grey
  only, in the tool and in the stand-ins).
- Text laid over other text, or text narrower than about 120 px, in a default deal.

## Constraints (from the repo)

- Site: Astro 5, static, Cloudflare Pages. Studio: Sanity v6, `studio/`, its
  own deploy (`deploy-studio`). Studio tools are React components registered in
  `studio/sanity.config.ts` (`altTextTool`, `bulkSketchTool`, FontsTool). The
  rooms branch adds the Rooms tool.
- Astro components cannot run in Studio. Studio already imports `src/lib`
  modules (`rowText`, `rowShapes`) and the rooms demo bundled the room renderer
  with the Studio tool, so sharing plain TS between site and Studio is
  established practice.
- Studio's JavaScript is public. It must carry no secrets. Private data loads
  through admin Functions behind Cloudflare Access.
- Client rooms (not merged; branch `claude/lucid-cannon-67gz2e`): the room page
  is a static shell, `room-shell.astro`, that draws `/for/<company>/room.json`
  with `src/scripts/room/room.ts` using `src/styles/room.css`. Room data is
  in D1 and a private R2 bucket. The current layout is a three-column top
  (`--room-cols: 10rem 5fr 7fr`) with a 760px phone breakpoint. This spec
  depends on that branch merging, or on building on top of it.
- Existing CI guards the `/portfolio` grid (`check-grid-spacing`,
  `freeze-layouts` and the `test-*` workflows) and is not touched by layouts on
  other surfaces.
- Open PRs only when Chris asks.

## Concepts

- **Lattice**: a stack of layers. A layer is *tracks* on an axis: sizes may be
  unequal (the Beaver County Times 1-3-2-2-2 grid), with gutters that have
  width and are tracks you snap to the edges of but never place inside; or a
  *baseline* of rows at the text's leading. Layers rank from coarse structure to
  fine units (as in the InDesign spread Chris showed), can be turned on and off,
  and are saved by name and reused. A lattice belongs to a frame ratio. Chris
  picks the lattice with a button; the dealer deals inside it. A layer can be a
  *column count*: Gerstner's "mobile grid" for Capital layers 2 to 6 column
  structures on one square of 58 units, with 2-unit gaps, so every count divides
  with no remainder, and the same divisions run down the page (so a field is a
  square and a picture spanning equal columns and rows is a square). See the
  research notes. The first lattices are listed under "First version".
- **Frame**: a width range plus a lattice. A layout has as many frames as
  Chris sets breakpoints (wide desktop, laptop or tablet, phone, or others), each
  with its own lattice. Within its range a frame is fluid: tracks are fractions
  and stretch, while gutters and baseline rows hold their size.
- **Width scrub**: the canvas can be dragged to any width, so he sees where a
  frame strains and can add a breakpoint exactly there.
- **Box**: a rectangle holding text or an image (or the room's Loom frame). Its
  content is bound by *role* (for example "sketch thumbnails", "words",
  "large view"), never by asset, so a layout contains no private references.
  Boxes may overlap and have an explicit stacking order.
- **Snapping**: each edge of a box snaps to the nearest guide on its own axis.
  Both edges of a box snap independently, so a corner on a point is just two
  edges landing together. Every box has a lock level, set per box:
  *Locked* (edges always jump to guides), *Snap* (a magnet within 14 screen px,
  Alt held to bypass), *Free* (no help). Text boxes also snap top and height to
  whole baseline rows and width to tracks. A guide drawn on screen sits on the
  inside of the box edge it marks (a left edge's line starts at x, a right edge's
  line ends at x), so an edge on a guide looks like it. Where one layer's column
  ends where another's starts, one line is drawn.
- **Flow region**: a box holding a variable number of items (the sketch
  thumbnails). Behaviour is set per region, default *grow* (the lattice repeats
  and the page gets longer); *cap* (a fixed capacity with "+N", paging or scroll)
  is the alternative.
- **Text**: each box holds its own text and may split into 2 or 3 columns inside
  itself. A single switch, set per layout, chooses the type source: *Site*
  (the site's existing styles, the default) or *Own* (a short list of type
  styles Chris defines in the tool: size, leading in baseline units, weight,
  case, tracking, for example display, headline, deck, body, caption, folio).
  Both sit on the same baseline unit. Switching changes the type only; boxes,
  tracks and snapping stay put. Own styles are Chris's to define; the tool
  ships none beyond plainly placeholder ones.
- **Inventory** (how a session starts): the tool opens by asking what the layout
  is for and what goes in it. Chris clicks in pieces, in bulk: sketches, text,
  header, video, image, and so on, each with a count (and, for text, an amount).
  That list is the set of pieces the dealer deals; nothing outside it appears.
  Where the layout is attached to real content (a post, a room), the inventory
  is filled from it (a blog post's word count, a room's actual blocks) and
  Chris only adjusts. With no content yet, he sets the amounts by hand. Pieces
  are boxes of a kind (header, text, image, video, sketches) with plainly
  placeholder content until real content arrives.
- **Guides**: shown in the tool, never rendered on the site. A "as visitor sees"
  view hides them. Mirror and flip-upside-down are non-destructive view toggles
  for judging harmony.
- **Narrower frames**: a frame he has not composed derives from the nearest wider
  one and he can recompose it at any time. Default rules (deliberately plain
  placeholders): the wider frame scales fluidly down to a minimum width; below
  it, boxes stack full width in reading order (top to bottom, then left to right
  by position) and flow regions drop columns (the room page already drops its
  thumbnails to 3 columns at 760px).

## Exploration (the find loop)

Chris reacts well to real mockups with real content and has trouble generating
from a blank page. Everything here serves that. Nothing in it is AI: the deal is
seeded randomness over Chris's own lattice, pieces and dials, so a seed
reproduces its layout.

- **Deal**: arrange the room's real blocks on the lattice at random within his
  dials. It extends what the site already does (the gather and `freeze-layouts`
  deal layouts from a seed, and Chris freezes the ones he keeps).
- **Contact sheet**: deal 24 to 48 layouts at once as small thumbnails with real
  content in them; open one to work on it.
- **Lock and reroll**: pin the boxes he likes and deal the rest again.
- **Nearby variations**: from a layout he likes, its neighbours (one box nudged,
  two swapped, a span changed), with an undo trail to walk back.
- **Dials on the deal**: how much overlap, how often edges leave the lattice,
  one dominant box or even sizes, symmetric or not. They bias the deal and never
  choose.
- **Saved variants**: several layouts per room, flipped between and compared
  side by side.
- **Reference underlay**: an image under the canvas (a newspaper front, the Twen
  diagram, an InDesign spread). He places boxes against it with snapping and can
  trace its guides into a lattice he saves.
- **Whole-layout operators**: swap big and small, shift the lattice one unit, let
  exactly one box break the grid, plus mirror and flip.
- **Content sweep**: a slider takes the room from 2 sketches to 40, with the
  narrower frames beside it.
- **Visible breaks**: edges that are off the lattice are marked, so a break is
  deliberate. This is a fact shown, not a score.
- **Tiny-book view**: the contact-sheet component also shows one layout's
  sequence small (for a room, each phase as a page in a row), so the whole
  rhythm stays in view. Inspired by Andrea Trabuco Campos's tiny hand-made books.
- **Ratio sets** (later): pick a ratio and box shapes snap to proportions derived
  from it.

## Stage 0: the trial (gate before the full build)

A throwaway page, not Studio: the dealer and contact sheet, using the
prototype's snapping. Go if a wall of about 30 gives Chris a couple of "wait,
that" reactions. No-go if it does not.

Result. The first trial (the room's blocks on 12 equal columns) was not enough:
too chaotic, edge-hugging, no video guarantee. After reworking the dealer (shared
edges, an inner margin, one *Loose* dial) and then testing the success marker on
text and images alone, on lattices read from his references, Chris called the
layouts excellent and said Six and Rail read as real editorial layouts. Dealing
stays. The trials are throwaway and nothing in them is kept unless Chris asks:
https://claude.ai/artifact/75WZntF9v5U4uVNiW74oNu (room trial) and
https://claude.ai/artifact/7XpNVPAowZpLQcfBXzHLEA (text trial).

Plan 1 build (exploration core), interim verdict, 6 December 2026: Chris opened
the Layouts tool in the trial Studio and said "I think this is good so far." He
reported one fault, captions overlapping their pictures in the preview, since
fixed. This is not yet the full acceptance (finding a layout he would use on all
three lattices); it stays open until he says so.

What the trials taught, now requirements for the real dealer:

- **Shared edges.** Boxes start and end on a few shared lines per deal, not on
  every possible line.
- **No text on text, no narrow text.** Overlap is a deliberate break, offered
  only at high *Loose*, never for text, and each off-lattice box is marked "off".
  A text block is never narrower than about 120 px.
- **Tops on shared rows.** Boxes start on row lines of the lattice, and prefer a
  top another box already uses. Open weakness: five or six distinct tops across
  nine boxes is still loose; the real dealer should *fill fields* the way a
  Capital page does, not stack boxes by column height.
- **One dial.** *Loose* replaces overlap, off-grid, hero and tidy.
- **Exact inventory.** Counts are exact; the page grows to hold them; a piece that
  does not fit is reported, never silently dropped. Video appears only when
  counted.
- **Text amount** (Little, Some, Lots) sets block length when there is no real
  content to size from.
- **Baseline.** Lines of a lattice share one unit; measured 0 px deviation on all
  lattices in the trial.
- **Pixel-exact guides** as described under Snapping.

## Approaches

- **A. Layout as data with one shared renderer. (Chosen.)** A layout is a small
  JSON spec. One plain-TS module turns it into markup for both the site and the
  Studio canvas. Tracks render as native CSS Grid (unequal tracks, gutters as
  tracks, boxes as spans, baseline as rows at the leading); only free-placed
  boxes are absolutely positioned, in fractions of the frame. Public layouts
  live in Sanity as a `layout` document. A room's layout travels inside the
  private `room.json`. Cost: building the canvas, the module and the phone rules.
- **B. The tool writes Astro and CSS files into the repo.** Static and fast, but
  publishing needs a git path from Studio, and private rooms are never in a static
  build, so it cannot serve the first surface. Dropped.
- **C. Embed an existing editor (GrapesJS or similar).** Quick to stand up, but
  its model is HTML elements, classes and CSS properties (the Webflow problem),
  its output would become the site's source of truth, and lattices, gutters and
  baseline snapping would be bolted onto someone else's model. Dropped. Not
  because of size.

Chris picked A. Snapping was prototyped in a throwaway page (about 250 lines,
no library): https://claude.ai/artifact/5asbSABMSbgtvME6TJKZxe . The
prototype's one flaw, snapping a single corner to a single target, is replaced
by the per-edge rule above.

## Hand editing, slice one (decided 6 December 2026)

Chris decided: boxes snap by default; no per-box lock levels for now, one
Free toggle for the whole layout; editing happens in the working pane; the
middle of a box moves it and an edge resizes it; text never overlaps text and
pictures may overlap and are marked OFF. Plan:
`docs/superpowers/plans/2026-12-06-layout-hand-editing.md`.

## Decided by Chris

- Compose inside Studio, as a full-screen tool, as long as private things stay
  private.
- A composition can be a one-off, a template, or both together (a mix of pinned
  boxes and flow regions).
- Grids are lattices: any set of guides, including the comic-page construction
  Chris uses (thirds, squared bands, diagonals, circles) and triangular lattices.
  Those come later. Orthogonal tracks and baseline come first.
- Edges on guides is how he places things. Rectangles are what he composes in.
- Each box holds its own text. Threaded text is wanted later and shaped text
  would be welcome, but rectangles first.
- Flow regions: chosen per region, mostly grow.
- Responsive: web has many breakpoints, not two. He sets any number. Narrower
  frames start from rules and he recomposes any of them.
- Bleed: a box can bleed past the content width to the screen edge. It is a
  per-box toggle, off by default (the frame holds the box). Chris does not use
  bleed today, so it is deliberately a quiet, rarely used control.
- A default lattice exists, and Chris can change which saved lattice is the
  default whenever he wants. New layouts open with it.
- The find loop and its aids are wanted (deal, contact sheet, lock and reroll,
  nearby variations, dials, saved variants, reference underlay, operators,
  content sweep, tiny-book view). Chance dealt from his own lattice and pieces is
  acceptable as long as he does all the choosing and editing.
- A trial gates the full build. It has passed (Stage 0).
- The lattice is chosen with a button, per layout.
- A type-source switch, per layout: the site's styles or Chris's own short list.
- A session opens with an inventory (pieces and counts). Exact counts first, not
  ranges: variation comes from where things land.
- No transparency anywhere.
- Of the trial lattices he likes Six and Rail most.
- One page versus several pages as a structure to try (a contents page and a page
  per phase) is not in the first version (Chris, 6 Dec: "nah"). It stays possible
  later. Until then a layout is one page.
- The first version is the cut below.

## First version

In:

- A Studio tool, "Layouts": a canvas, the widest frame first, with a width scrub
  and narrower frames at breakpoints Chris adds. Each starts from the rules and
  can be recomposed.
- Lattice editing: track layers (unequal sizes, gutters) and a baseline layer;
  save, name, reuse. A lattice picker (buttons). Ships with: **Mobile**
  (shown as **Gerstner** since 8 Dec; id unchanged)
  (Gerstner's 58 by 58 unit square, layers of 2 to 6 columns, header strip above;
  see the research notes), **Six** (six equal columns, baseline only) and **Rail**
  (a thin column then wider ones, 1-3-2-2-2-2 of twelve; my reading of the
  Beaver County caption).
- The inventory step at the start (see Concepts), with real content filling it
  where a layout is attached to content.
- The type-source switch (Site or Own).
- Text and image boxes bound to the room's roles, with per-edge snapping,
  locked/snap/free, overlap, stacking order, and a box's own internal columns.
- Flow regions with grow or cap, set per region.
- Mirror, flip and an "as visitor sees" view.
- A layout saved to a room; the room page renders from it with the shared
  module. A room with no layout is unchanged.
- The find loop: deal, contact sheet, lock and reroll, basic dials, saved
  variants, reference underlay with tracing, content sweep.

Later: the **Twen** lattice (needs a primary source; the readymag page returned
403 to scripts, so Chris is bringing it) and a properly measured **Channels**
lattice (the trial's was read by eye off the Hopkins diagram; the **Clusters**
lattice from the InDesign spread likewise); a *fill the fields* dealer; one page
versus several pages and the tiny-book sequence view; forms of the
phase outline beyond column and strip; nearby variations and the whole-layout operators beyond mirror and flip
(the builder may pull them into the first version if cheap); ratio sets;
circles, diagonals and triangular lattices; rotation and tilt (cheap, so Chris
may ask to pull it in); plain
shapes; uploaded cutouts; threaded text and text into shapes; non-rectangular
images; case studies, the page builder and the gather; reformatting existing
pages.

## Data and privacy

- Spec shape (illustrative; the builder settles details): `{v, lattices[],
  frames[]}`, where each frame holds its width range, a lattice reference, boxes (role,
  kind, edges as track/unit positions or frame fractions, lock level, stack
  order, own columns) and flow-region settings.
- Binding is by role, so a spec holds no asset ids and is not itself private.
  Even so, a room's spec lives with the room in D1 and is edited through the
  existing admin Functions behind Cloudflare Access, never through Sanity's
  public dataset or a public bucket.
- A room's saved spec embeds a copy of the lattices it uses, so a later edit to a
  shared lattice never silently moves a delivered room *(my call)*.
- Public surfaces, when they come, store layouts as Sanity documents.

## Left to the builder

- The exact JSON shape, migrations and the D1 column or table for a room's spec.
- Track units: whole units, fractions, or rem, and how they scale between
  frames; how text boxes round to whole baseline rows.
- Canvas internals: SVG or DOM, hit-testing, handles, undo.
- How a bleeding box is drawn and clipped (to the viewport edge, with no
  sideways scroll), and how it behaves in the narrower frames.
- Where the "default lattice" setting lives (a flag on the saved lattice, or a
  tool setting).
- Testing: the snap function and the renderer are pure, so they can be unit
  tested in Node as the gather styles are (`scripts/test-*.mjs`).
- **Baseline snapping must be proven by measurement, not asserted.** Chris has had
  several earlier attempts (other chats) that claimed a baseline grid and never
  snapped anything. Required: every text style has a line height of whole baseline
  units; every vertical distance between boxes is whole units; each text style's
  baseline offset inside its line box is calibrated at runtime (after the fonts
  load) and compensated; block tops and heights land on the unit. The test
  measures the real baselines in a browser, by an inline zero-height probe, and
  also checks glyph pixels independently (bottom edge of capitals in different
  text styles and sizes), and fails if any non-overlapped line is more than
  0.5 px off a grid line. The trial page was checked this way: 552 of 552
  baselines on one line by probe, and 75 of 75 non-overlapped lines within 0.6 px
  by pixels. Before the fix, 100 of 552 shared a line, with 11 px the worst.

## Calls I made (mark any you want changed)

- Breakpoint numbers: none fixed. The tool offers common widths (including a
  Surface Pro-class laptop) to start from; Chris sets the real ones. The room
  page's existing 760px phone breakpoint is the one that exists today.
- Embedded lattice copies inside a room's saved spec.
- Default narrower-frame rules as above (fluid scale, then stack and fewer
  flow columns).
- The baseline unit comes from the room's body leading (15px at 1.5 today); the
  builder reads it from the site's tokens. Mobile is the exception: its unit is
  one line, so it takes the unit from the lattice (10 px in the trial, a 580 px
  square).
- Lock levels, the 14px snap radius and Alt-to-bypass are the prototype's values.
- Until Chris sets one, the default lattice is a plain placeholder: 12 equal
  tracks across the site's content width (`--content-width`, 72rem), with a
  baseline at the body leading. It is labelled as a placeholder in the tool and
  is not a design suggestion. (The trial opened on Mobile; Chris has not named a
  default.)
- Text in the trial was 9 px on a 10 px line in Mobile and 12 on 16 elsewhere:
  stand-in sizes only.
- Mobile's "gutter is 2 units" at the site's baseline would be wide (32 px at a
  16 px line); the builder picks the unit per frame and checks readable measures.

## Lock and reroll (built 6 December 2026)

Lock toggles the selected box (a solid ink square marks it). Reroll deals the
selected layout again from a new seed with every locked box held exactly where
it is; the rest of the inventory is dealt around them, counts stay exact, and
the result is a hand edit, so Reset returns to what was dealt. Locks ride in
the saved spec as `locked` on a box. With nothing locked, Reroll is a fresh
deal of the same inventory in place.

## Slice two so far (6 December 2026)

Built after slice one: lock and reroll, add and remove boxes (a new piece is
dealt around everything held), a reference picture (local to the tab, shown
under 1px box outlines, never saved or sent), and reopening a kept layout:
clicking it in the Kept strip adds it to the wall as an editable layout, its
mirror and flip become the view, Keep then saves over the same document and
"Keep as new" (shown only for a reopened layout) makes a copy.

## Lattice editor (built 6 December 2026)

Lattices tool button opens an editor: name, unit, width, header strip and a table
of layers (equal columns, or tracks typed as a list with the layer's gap). Every
layer must fill the width exactly. A saved lattice is a `latticeDef` document
(geometry only) and joins the lattice buttons; custom lattices have no repeating
squares (they deal like Six and Rail). A layout dealt on one carries a copy
(`latticeDef`) so it stays reproducible after the lattice is edited. Editing or
deleting a lattice under the wall clears the wall. Not yet: a default lattice,
and reconciling an opened layout whose embedded copy differs from the current one.

## Picture shapes (6 December 2026)

Pictures no longer assume a square. Each image takes a shape by chance: 4:5 and
5:4 carry 64 in 100 (the site's rule), the rest are breaks from it (1:1, 3:2,
2:3, 4:3, 3:4, 16:9, 9:16). On Six, Rail and custom lattices the height follows
the shape exactly. On Mobile a picture is a block of modules: as many rows as
come nearest the shape, within one square, so shapes there are approximate.
The dealer also prefers candidates whose snapped shape is closest to the one
rolled. Ruling: a non-square picture on Mobile is on the lattice if both its
edges sit on the layer's rows (the earlier "Mobile pictures are squares" rule
is dropped).

Default lattice (built): the Default button marks the current lattice, kept in
this browser; the tool opens on it once the saved lattices have loaded.

## Frames (built 6 December 2026)

A layout can have frames: the same pieces dealt again, from the rules, on
another lattice (usually a narrower one Chris built in the lattice editor).
The Frames row shows the layout and its frames as tabs; Add frame picks the
lattice; each frame is recomposed with the same tools (move, resize, lock,
reroll, add, remove). Keep saves the layout with its frames (each carries a copy
of its lattice); reopening brings them back. Up to 12 frames. Not yet: a width
scrub that moves through the frames, and carrying edits from the wide layout
into a frame by rule.

Width scrub (built): with frames, a slider from 100 px to the layout's width
picks the frame that applies at that viewport width (the widest frame that
fits, else the narrowest) and opens it for editing.

## Rooms, first bridge (6 December 2026)

The rooms branch is not merged and its page is a first pass Chris will
overhaul, so the tool does not reach into it yet. What works now: a **Room**
lattice (the room page's columns, 16 + 16 + 22 units, with six equal columns as
the finer layer), a **Room set** button (header 1, text 3, image 6, video 1:
company, phases, words and notes, thumbnails and stage, the video), and a **CSS**
panel that gives the layout and its frames as CSS grid (one column and row per
unit, frames as max-width media queries) to paste into `room.css`. Still to do
once rooms merges: a room carries its layout in its private data and the room
page renders from it with the shared module.

## Blog posts on a layout (2026-12-07)

Chris: Make post draft "made a post, I wrote where the text was in the text editor, and it just did the default layout of all text and imagery rather than the chosen layout." The first version only stacked placeholder blocks; the page never read the layout.

- **Make post draft** now also stores the layout (as seen, mirror and flip applied) in the post's `layoutSpec` field (Details > More). Boxes only, no images.
- **The page** (`components/LayoutPost.astro`): when `layoutSpec` parses, the body is cut into pieces (`lib/layout/postFlow.ts`): each picture or embed is a piece, each run of text between pictures is one, up to a **Next box** line. Pieces take the layout's text, picture and video boxes in reading order (top to bottom, then left to right) and sit on a CSS grid of one column per unit across the article. Heads and sketches take no box (the post's title is the head). Pieces past the last box flow below as an ordinary post. A missing or broken `layoutSpec` is an ordinary post.
- **Next box** (`boxBreak`, `/next`, + menu): the line between two text boxes. The draft puts one between neighbouring text boxes. In a post without a layout it renders nothing.
- **Pictures** fill their box, cropped from the Studio hotspot (photos may be cropped, per the gather crop rule). Width and height come from the asset so space is held before load.
- **Phone**: one column in the same order, pictures at their own shape.
- Rows are at least one unit tall and grow when the words need more, so long text pushes the boxes below it down rather than overflowing.

Open: whether logo marks in a post should be contained with air instead of cropped (the crop rule says marks are never cropped; the page cannot tell a mark from a photo).

### Use on post (2026-12-07)

Chris made a post with the first Make post draft, which saved no layout, and wanted the kept layout back on it. **Use on post** (next to Make post draft) lists blog posts once each; picking one writes the open layout (as seen) to that post's draft, or to a new draft made from the published post. The published post is never written. The body is fitted without changing a word (`fitBodyToLayout`): a Heading block at the very start joins the first text box, and a run of k text boxes meeting exactly k text blocks gets Next box lines between them. A run with more or fewer blocks is left as written, and the note says how many places need a `/next`.

### Text shared across boxes (2026-12-07)

Chris asked for text to flow across boxes the way threaded frames do in InDesign, so he never has to decide where a box ends. On the page, a run of text boxes next to each other in reading order now shares the text between them, a paragraph at a time: each box gets a share of the words close to its share of the run's area (`shareText` in `postFlow.ts`). A box never ends on a heading or in the middle of a list; a Next box line still decides where a box ends, so `/next` is now an override, not a requirement. Boxes grow to fit, so nothing is cut off. With too little text the spare text boxes stay empty and pictures still land in picture boxes. Splitting inside a paragraph (true threading) was left out: it needs fixed box heights and measuring in the browser.

### Placement by kind (2026-12-07)

Chris's post had been made for one layout and then put on another; text landed in a picture box. Content is now placed by kind, not by position: pictures, embeds and other blocks fill the layout's picture boxes in reading order, all the text is shared across its text boxes by area (only a Next box line separates text; a picture between two paragraphs no longer does). A post can go on any layout, whatever order it was written in. Leftover pictures flow below the grid; a box with nothing for it stays empty. This replaced `fitBodyToLayout`: Use on post now only sets the post's layout and leaves the body untouched.

### The layout adapts to the words (2026-12-07)

Chris: he can never predict how much text a box will hold, so a post must not keep the layout's blank space when it has less, and must give way when it has more. A text box on the page is now as tall as its text needs (`textRows`, an estimate from characters, the article's width and the reading type, with one row spare); boxes below it close up or move down, keeping the gap the layout had between each box and the one above it in the same columns (`fitHeights`). Pictures keep their size. A box with nothing in it is not drawn and counts as no height. The estimate runs on the server; the grid's rows still grow if the text turns out taller, so a low estimate costs a little blank, never overflow. Measured on a fixture, boxes come out 40 to 60px taller than their text. Replaces the earlier tail-only shrinking.

### Tight gaps (2026-12-07)

Chris found the page's vertical gaps too large. On the page, each vertical gap the layout drew between a box and the one above it is scaled by `GAP_SCALE` (0.5, in `postFlow.ts`); the space above a box with nothing above it is scaled too. Sideways gaps are the layout's columns and are not scaled. Set it to 1 for the layout exactly as drawn. A constant, not a Studio setting, on purpose: fewer choices.

### Desktop scale (2026-12-07)

A post on a layout was held to the 52rem (832px) column of a plain post, with 16px text: narrower than the site's frame on every screen, and small for reading on a desktop. Chris chose 18px. A post on a layout now spans the content frame (1104px at full width, `LAYOUT_PX`), its text is 18px there and follows the grid's width on smaller laptops down to 16px, and the box-height estimate is made at that frame and size. Phones are unchanged (16px, one column). Plain posts are unchanged.

### Layout view (2026-12-07)

A blog post has a second view in the Studio, **Layout**, that shows the post's real words and pictures on its layout and lets boxes be moved, resized, added and deleted, and content be dragged between boxes (pins). Every edit changes only the post's own copy of the layout, on its draft. Design and as-built notes: `2026-12-07-post-layout-view-design.md`.
