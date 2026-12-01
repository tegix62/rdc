# Studio overhaul: design

Date: 1 December 2026. Mockups: https://claude.ai/artifact/TmEe3AnuyYcUcrGExmQyuT (private to Chris).

## Why

Chris edits the whole site in Sanity Studio and never touches code. Studio
grew by trial and error, and he now works around it: he scrolls and clicks
past things he never uses to reach the few he does. He wants an editing
experience as direct as Webflow, which the site migrated from.

What he actually does, in his words and in order of frequency:

1. **Edit a project page.** Projects → a project → Edit → it opens on the
   Tile tab → he switches to Project page (or All fields) and scrolls to the
   page builder. Credits, Search and Legacy go untouched.
2. **Add a grid item.** Title, slug (auto, sometimes adjusted), Main Project
   Image, Category, Parent Brand, Asset Type. He skips Grid Thumbnail, Medium,
   Year and everything else. Alt text he leaves for the Alt Text tool.
3. Occasionally: page copy, a blog post, Site Settings.

The page builder is, in practice, **media row after media row**, in blog
posts and pages too. The media row is the block whose spacing is settled
and that he trusts. What hurts is editing one: a vertical list of vague
item names ("Image", "Video"), sentence-long radio lists for layout and
slot shape, and a dialog per item full of settings.

## Goals

- A project opens on its page builder. A grid item opens on a short form.
- The media row is edited as a row: a live miniature of itself at real
  proportions, drag to reorder, one-tap controls for layout, slot shape and
  panel. Equal slots and slot shapes stay first-class.
- The media row absorbs text. A row item can be image, video or **text**,
  so a 50/50 image-and-text split is a two-item row. Text has full rich
  editing (headings, bold, italic, lists, links, embeds) and can carry a few
  small **notes** pictures under the words, tidy and aligned to the
  case-study formatting, not scattered.
- Grid items ("Pieces") browse as a thumbnail gallery with category
  filters, **search** (title, parent brand, asset type) and a **List** view
  toggle.
- A rarely used **grid block**: a portfolio-style packed grid on a page or
  post, filled by hand-picked pieces or a filter (category, parent brand,
  sketches), with per-piece weighting (S/M/L) so chosen pieces show larger.
  It fills the area horizontally and vertically, like the portfolio's All
  view.
- Fewer tools and lists: remove what he never opens.
- Studio looks like his practice, not Sanity's (see Look).
- Works well on phone and desktop. He edits on both, often.

## Non-goals

- No change to the site's fonts or visual design, except what's needed to
  render the new row items (text, notes) and the grid block.
- Not splitting `caseStudy` into separate project and piece document types
  (see Approaches).
- Not fixing the open threads that aren't Studio-redesign blockers: draft
  webhook, first backup run, the merch-view test.
- Not deciding where sketches finally live on the site. Bulk Sketch stays
  until that's settled. Sketches may later feed notes or the grid block.

## Anti-goals (failure even if it technically works)

- Anything that breaks live pages or loses content in the ~80 caseStudy
  documents, blog posts or pages.
- A new interface that is busier than the old one. Compact, but never
  clogged.
- The rounded-pill "generic AI design" look.
- Breaking the Studio Chris uses daily while work is in progress.

## Look

Chris's direction, applied to Studio wherever Sanity allows:

- Square corners. 1px boxes. No squircles, no pills.
- Selection is one opaque 1px edge (or, where it reads better, a dark
  inverted version), never a translucent border. A heavier bottom edge is
  reserved for small, locked-in buttons like Publish, seen once or twice per
  screen, and never on wide items such as list rows.
- Compact: small type, tight spacing, little white space, especially on
  phones.
- His navy (`#002885`) as the accent, his mark in the corner of the
  navbar, light and dark both.
- Field labels short; explanations move into the description underneath.
- Studio keeps its own interface typeface. The site's fonts are not touched.

The theme, logo and title use Sanity's supported theming. Square corners
and the selection style need a small custom stylesheet over Sanity UI.
That is accepted, knowing a Sanity upgrade may need it touched up.

## Decisions already made

| Area | Decision |
|---|---|
| Top bar | Content, Click to edit (Presentation renamed), Alt text (with a count of images missing alt text), Sketches (Bulk Sketch renamed). |
| Removed tools | Vision. The Preview view beside forms (Presentation covers it). Fonts leaves the top bar. |
| Fonts, Tags, Contact Form | Reached from inside Site settings. Their data stays where it is. |
| Side list | Work: Projects, Pieces, Sketches. Writing: Pages, Blog. Then Site settings, opening straight to its single document. Counts beside lists. |
| Project form | Two tabs: **Page** (default: intro card, then page builder) and **Tile & details** (tile picture, category, credits, search blurb, password, the rest). Legacy disappears once emptied. |
| Page builder rows | Shown as miniatures of themselves, not "Media Row · 3 items". |
| Add-block menu | Media row and grid block up front; the four specialty blocks in a closed "Rarely used" group. Other older block types stay in the schema so existing content renders, but can't be added, then get converted to media rows (stage 4). |
| Media row item editor | Image: picture, caption, then More (alt, serve as uploaded, print mode). Video: file or link, playback, poster, then More. Text: rich text plus notes. |
| Grid item form | Picture first; title and address (slug) fill in from the filename; Category, Parent brand ("Belongs to"), Asset type ("What it is") as chips where short. Everything else under one closed More. Grid Thumbnail survives under More. Duplicate slugs are flagged. |
| Phone | Item settings open as a bottom sheet, not stacked dialogs. |

## Phone and desktop feel

Compact for the eye, roomy for the finger. Measured on the mockups at iPhone
size, every control was 26 to 32px tall with 4px gaps, too small for a thumb.

- On touch screens (`pointer: coarse`), tap targets reach 40 to 44px and
  chips sit 6px apart. With a mouse, the compact sizes stay.
- Long single-choice lists, like slot shapes, scroll sideways in one line on
  phones.
- Reordering never fights page scroll: drag by the numbered handle or with a
  long press, plus Move left/right buttons in the item sheet.
- Publish stays at the bottom on phones, where Sanity already puts it.
- Row items open as a bottom sheet on phones. On wide screens the item
  settings sit beside the row.
- A selected chip shows the opaque 1px edge plus a heavier label weight.
- Desktop keyboard in the row editor: arrows move between items, Alt+arrow
  moves an item, Enter opens it, Esc closes.
- Files can be dropped onto a row or onto the Pieces gallery.
- Nothing depends on hover.

## Blog posts

Writing a post should be easy. Today it is one long form, with the body (the
only place he writes) as the last field, under nine others.

- Two tabs: **Write** (default) and **Details**.
- Write is laid out like the post: header image drop zone, title in large
  type, a one-line meta row (category, date, address), then the body. A
  toolbar with H2, H3, bold, italic, link, list, quote, then + Row, + Image,
  + Embed. Slash commands stay.
- Rows inside the body use the stage 2 row editor and show as miniatures,
  not grey "Media Row · 3 items" boxes.
- Details: category as chips, excerpt with a character count, date filled
  in on publish. Under one closed More: card image (falls back to header),
  search description, address, author (pre-filled "Chris Rumeau"), audio
  narration.
- Insert menu narrows to row, image, embed, grid. Full image, Media + Text
  and Video leave the menu, and existing posts still render.
- Phone: writing fills the screen, Details a tab away.
- The "Preview beside" bar goes with the Preview view. "Open preview" stays
  as a link. Previews only reflect drafts after a rebuild, and the draft
  webhook isn't set up. That is noted as the thing that would make preview
  feel live, but it's out of scope here.

Stage 1 covers the tabs, field order, defaults and insert menu. Stage 2
covers the writing layout and row miniatures.

## Approaches

1. **Rebuild in stages on the existing schema (chosen).** Keep the single
   `caseStudy` type and every field name the site reads. Reshape the forms,
   structure and look, and add custom inputs. Ship stage by stage, so Chris
   feels each step. Big custom editors go to a trial Studio first.
2. **Split projects and pieces into two document types.** Cleaner forms on
   paper, but it rewrites every document, every `parentBrand` reference and
   every site query, for little gain over 1. Rejected: high risk, small
   payoff.
3. **Only Sanity's built-in options.** Fast, but the media row stays a
   dialog with a thumbnail grid, not the row that shows its own layout,
   which Chris confirmed is what he expects. Rejected as an end state. Its
   pieces are folded into stage 1.

Chris picked 1.

## Stages

1. **Clean-up and look.** Top bar, side list, removing Vision and the
   Preview view, Fonts/Tags/Contact Form under Site settings, the two
   project tabs with Page as default, the six-field piece form and its
   order, short labels, theme, mark and stylesheet. Mostly removal and
   reorganising. No content changes.
2. **Media row editor.** The custom row input (miniature, drag, chips,
   item inspector, bottom sheet on phones), plus the new **text** item type
   with notes. The site renders text items and notes inside rows
   (`src/components/Sections.astro`), in the existing row spacing system.
   Also in stage 2, a quick win: the **add-block menu as a thumbnail grid**.
   Sanity's insert menu supports `views: [{name: 'grid', previewImageUrl}]`,
   where `previewImageUrl(schemaTypeName)` returns a picture per block type.
   Media row, Text and Grid (and, behind Rarely used, the specialty blocks)
   show as small labelled pictures instead of a text list, with a List view
   kept as the other option. Chris recognises things by sight. The builder
   makes the preview pictures (simple drawings of each layout, in the house
   look) and decides how to serve them; the menu is `components/BlockMenu.tsx`
   from stage 1, which already controls which blocks it offers. *(added at
   Chris's request, 1 December)*
3. **Pieces gallery.** A custom Structure pane for Pieces: gallery and
   list, category filters, search, "+ New piece".
4. **Convert and prune.** Convert remaining old block types (full image,
   two-up, three-up, image+text, media+text, video, text, …) to media rows,
   then remove the types and any fields that are empty everywhere. Starts
   with a fresh field-usage count, as below.
5. **Grid block.** Studio block plus site rendering. It shares the packing
   logic with the portfolio's All view, so it's done together with the
   Brand Identity filter work, which needs ironing out in its own right.

## Constraints

- **Field names are load-bearing.** The site's GROQ queries read them.
  Renaming or removing one needs a content migration and a query change in
  the same step. `node scripts/test-schema-shape.mjs` asserts form layout
  and counts and must be updated deliberately, not bypassed.
- **`pageType` splits the form.** Grid Item and Case Study show different
  fields.
- **Slash commands** call `defineBehavior` at import time, so keep it
  inside the factory (see the top of `components/slashCommands.ts`). Blog
  posts' slash commands (`/row`, `/grid`, …) must still work after the
  block menu changes.
- **Sanity UI 4:** use `gap`, not `space`. Span-rendered Buttons need
  `aria-disabled`.
- **Type check baseline:** `npx tsc --noEmit -p .` in `studio/` reports 25
  known errors. Don't add to them.
- **Verify:** `npx sanity build --yes` passes; the schema test passes;
  `scripts/test-presentation-handshake.mjs` passes when Presentation is
  touched. Follow the slash-command and Presentation browser tests for new
  browser tests.
- **Deploys are live, and so are pushes to `claude/**` branches.**
  `.github/workflows/deploy-studio.yml` deploys on push to `main` *and*
  `claude/**` whenever `studio/` changes, to the live host
  `rumeau-design-co`. Before any Studio change is pushed, that trigger has
  to send branch pushes to a separate trial host instead.
- **No Sanity access from the build sandbox.** The network blocks it, and
  nobody but Chris can log in. Field-usage facts come from the GitHub
  `audit.yml` job (reports on the `ci-reports` branch). It last ran on 22
  October 2026 and its section-level numbers look unreliable, so it needs
  fixing or re-running before stage 4 decides anything.
- **Content edits run as real writes.** Migrations go through a reviewed
  script with a dry run first, and the weekly backup gets its first manual
  run before stage 4.

## Trial Studio

Big editors (stages 2, 3, 5) are deployed first to a second Studio host on
the same project and dataset, for Chris to try with his own login. Because
the dataset is shared, the trial must not run migrations or write anything
the live Studio can't read. Schema additions (a new item type) are safe in
both directions only if the live site renders them, so a stage's site
change ships before Chris uses the new item in real content.

## Settled after review (builder's calls, marked so Chris can check them)

- **Mockups** are saved beside this file as
  `2026-12-01-studio-overhaul-mockups.html`, so the builder doesn't depend
  on the private link.
- **Grid block is a new type** (filled from pieces or a filter, sized
  S/M/L). The current `gridSection` (hand-placed pictures and words) stays,
  menu and `/grid` included, until stage 5 ships. Then `/grid` points at the
  new block, and any `gridSection` content is shown to Chris to keep,
  convert or drop. *(my call)*
- **Blog posts keep native rich text and inline images.** "Media row and
  grid block only" applies to the project page builder and Pages. In the blog
  body, the insert menu narrows to media row, grid, embed and inline image.
  `/split` inserts a two-item row with a text item once stage 2 ships.
  `/image`, `/video`, `/embed` and `/row` keep working. *(my call)*
- **Converted pages are checked by eye, not pixel-diffed.** Each converted
  page gets before/after screenshots at desktop and phone width for Chris to
  approve. Media-row spacing is the accepted house spacing, so small shifts
  toward it are expected. *(my call)*
- **Stage 5 is a placeholder in this plan.** The grid block and the Brand
  Identity filter get their own design conversation once stages 1 to 4 are
  in. *(my call)*
- **Text items in rows:** in equal-slot rows, a text item takes one slot's
  width. Its words sit at the top and notes along the bottom. If the words
  run longer than the slot, the whole row grows taller instead of clipping.
  In by-shape rows, a text item takes the width of an average item in that
  row. Phones stack as rows already do. *(my call)*

## Chris's answers after review

- **Specialty blocks** (Achievements, Video Hero, Stat Callout, Aesthetic
  Range): hidden from the main add menu but "micro-accessible just in
  case". They sit in a small, closed "Rarely used" group at the end of the
  insert menu (Sanity's `insertMenu` groups), not converted or removed in
  stage 4.
- **Getting to live:** stage 1 (clean-up and look) goes straight to the
  live Studio. The trial Studio is for the big custom editors (stages 2, 3
  and later 5). The `claude/**` deploy trigger is still fixed first, so a
  working branch never redeploys the live Studio by accident. Stage 1
  reaches live by merging to `main`.

## Refinements (Chris, 1 December, token-light round)

- **Tags:** no purpose found. The `tag` type is a name and an address, no
  field in any schema references it, and the site never queries it. Stage 1
  hides it from Studio's lists (schema and any documents untouched, so it's
  reversible). Stage 4 removes the type once the dataset's tag count is
  checked. *(my call, from Chris: "if you can't find a purpose, cool")*
- **Contact Form:** stays. The site reads it for the contact page. It lives
  under Site settings.
- **Credits:** stay as a folded panel under Tile & details.
- **Sketches:** unchanged for now. Where they end up (notes, grid block, or
  their own page) is decided after stage 3.
- **Videos in rows:** the poster defaults to the video's first frame, so a
  row shows a picture straight away. The poster picker folds under More.
  Lands with the stage 2 row editor.
- **Site settings:** one area for everything global (Settings, Fonts,
  Contact form). Existing field order stays.

## Left to the builder

- How the row editor is built inside Sanity's custom input API, and how
  drag, selection and the bottom sheet are done.
- The exact field shape of the text item and its notes, within the rule
  that it's a third member type of the row's `items` array and doesn't
  touch existing item fields.
- Where the alt-text count comes from and how often it refreshes.
- The trial host's name and how the workflow picks it.
- Wording of short labels and descriptions, in Chris's plain style
  (see EDITING.md and existing field titles).
- Updating EDITING.md, which still describes the cut Webflow migration
  workflow, and DEAD.md for anything removed.
