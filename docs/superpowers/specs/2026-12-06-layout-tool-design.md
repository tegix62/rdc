# Layout tool: compose form and layout, build the site from it

Status: draft for Chris's approval. 6 December 2026.

## Intent

Chris wants an instrument for making layout himself: the range from Eric
Timothy Carlson (loose, overlapping, collage-like) to the Fleckhaus/Hopkins
and Vignelli school of deep grid systems, and a disciplined grid he can break on
purpose. Describing layouts in words and sketching grids over screenshots loses
something each round. Webflow was considered and rejected as a model: it is
boxes, classes and properties, which does not help him find form or
composition.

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
5. The phone starts from plain rules and Chris recomposes it wherever he cares.
6. First proof: Chris designs the client-room layout himself.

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
- Chris needing to edit code or describe positions in words to get a layout.
- A look that departs from Chris's interface taste: hard edges, 1px rules and
  boxes, opaque 1px selection or inverted fill, compact, no rounded pills,
  nothing "with gaps".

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
  and are saved by name and reused. A lattice belongs to a frame ratio.
- **Frame**: a ratio plus a lattice. The phone is simply another frame with its
  own lattice.
- **Box**: a rectangle holding text or an image (or the room's Loom frame). Its
  content is bound by *role* (for example "sketch thumbnails", "words",
  "large view"), never by asset, so a layout contains no private references.
  Boxes may overlap and have an explicit stacking order.
- **Snapping**: each edge of a box snaps to the nearest guide on its own axis.
  Both edges of a box snap independently, so a corner on a point is just two
  edges landing together. Every box has a lock level, set per box:
  *Locked* (edges always jump to guides), *Snap* (a magnet within 14 screen px,
  Alt held to bypass), *Free* (no help). Text boxes also snap top and height to
  whole baseline rows and width to tracks.
- **Flow region**: a box holding a variable number of items (the sketch
  thumbnails). Behaviour is set per region, default *grow* (the lattice repeats
  and the page gets longer); *cap* (a fixed capacity with "+N", paging or scroll)
  is the alternative.
- **Text**: each box holds its own text and may split into 2 or 3 columns inside
  itself. Type uses the site's existing styles.
- **Guides**: shown in the tool, never rendered on the site. A "as visitor sees"
  view hides them. Mirror and flip-upside-down are non-destructive view toggles
  for judging harmony.
- **Phone**: the phone frame starts from rules and Chris can recompose it.
  Default rules (deliberately plain placeholders): boxes stack full width in
  reading order (top to bottom, then left to right by their desktop position);
  flow regions drop to 3 columns, as the room page already does at 760px.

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
- Phone: rules first, then he overrides.
- Bleed: a box can bleed past the content width to the screen edge. It is a
  per-box toggle, off by default (the frame holds the box). Chris does not use
  bleed today, so it is deliberately a quiet, rarely used control.
- A default lattice exists, and Chris can change which saved lattice is the
  default whenever he wants. New layouts open with it.
- The first version is the cut below.

## First version

In:

- A Studio tool, "Layouts": a canvas, desktop frame first, with a phone frame
  that starts from the rules and can be recomposed.
- Lattice editing: track layers (unequal sizes, gutters) and a baseline layer;
  save, name, reuse.
- Text and image boxes bound to the room's roles, with per-edge snapping,
  locked/snap/free, overlap, stacking order, and a box's own internal columns.
- Flow regions with grow or cap, set per region.
- Mirror, flip and an "as visitor sees" view.
- A layout saved to a room; the room page renders from it with the shared
  module. A room with no layout is unchanged.

Later: circles, diagonals and triangular lattices; rotation and tilt; plain
shapes; uploaded cutouts; threaded text and text into shapes; non-rectangular
images; case studies, the page builder and the gather; reformatting existing
pages.

## Data and privacy

- Spec shape (illustrative; the builder settles details): `{v, lattices[],
  frames{desktop, phone}}`, where a frame holds a lattice reference, boxes (role,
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
  sideways scroll), and how it behaves on the phone frame.
- Where the "default lattice" setting lives (a flag on the saved lattice, or a
  tool setting).
- Testing: the snap function and the renderer are pure, so they can be unit
  tested in Node as the gather styles are (`scripts/test-*.mjs`).

## Calls I made (mark any you want changed)

- Two frames only (desktop and phone), switching at the room page's existing
  760px breakpoint.
- Embedded lattice copies inside a room's saved spec.
- Default phone rules as above (stack, flow to 3 columns).
- The baseline unit comes from the room's body leading (15px at 1.5 today); the
  builder reads it from the site's tokens.
- Lock levels, the 14px snap radius and Alt-to-bypass are the prototype's values.
- Until Chris sets one, the default lattice is a plain placeholder: 12 equal
  tracks across the site's content width (`--content-width`, 72rem), with a
  baseline at the body leading. It is labelled as a placeholder in the tool and
  is not a design suggestion.
