# DEAD.md

What has been cut from the repo, what is left on purpose, and how to check
again. Reachability is traced by import and by building the site, not by
reading comments.

---

## Done

### Phase 1 — `765ab91`: 155 files, 12,528 lines

77 dispatch-only workflows (diagnostics, probes, live checks, superseded
audits, migrations that already ran) and the 78 scripts only they called.
Nothing a visitor can reach.

### Phase 2 — 141 files, about 24,000 lines

**Spent one-shots.** 29 more workflows that phase 1 kept because they had a
push trigger, but whose trigger only watched their own files, so they ran
once when written: 16 `diagnose-*`, the Sanity one-off writes
(`publish-site-settings`, `recover-client-logo-links`, `set-descriptions`,
`set-homepage-grid`), the studies (`study-gallery`, `study-references`,
`perf-compare`, `audit-urls`, `trace-shapes`) and the Webflow migration
(`migrate-content`, `example-sections`, `unset-dead-fields`). The
migration's push trigger re-ran it on any edit under `studio/migration/`, so
it went with its code. `studio/migration/data/caseStudyLayouts.json` stays:
`CASE-STUDIES.md` uses it. The scripts only those workflows called went too.

**Preview experiments** (Chris's call, 1 December 2026):

- The `/next/` sketchbook: 14 routes, `MomentPic`, and their Studio types
  and tools (`roadStop`, `printRun`, `issue`, `letterCut`, the Letters tool,
  the "free one" and new-homepage settings fields).
- The collage detail pages (`collage/[piece]`, `lens`, `study`).
- Picks boards and votes: the pages, `lib/picks.ts`, `lib/votes.ts`,
  `lib/endorse.ts`, `functions/api/picks.ts`, `votes.ts`, `endorse.ts`,
  `db/picks.sql`, the Picks tool, the picks tray in the Lands view, the Vote
  button on the portfolio.

**The gather's pocket rule** (tried 2 December 2026, not built): letting
the next grid tiles rise into the unused part of the side beside an opened
piece. A spike on the live page worked mechanically (Chateau Seven's hole
filled, the page 231px shorter, the opened piece did not move), but it put
other projects' tiles beside the piece, against Chris's "just populating the
side fully". The side is filled by bending the pieces' own boxes instead
(see HOW-IT-RUNS, The portfolio gather).

**Shelved switch-back options:**

- The Archive view: `InkMode.astro`, the `[data-ink]` styles, the
  `data-archive-src` swap in `Img.astro`, the plate numbers on portfolio
  tiles. The Archive Mark field and archive *cards* (the related-work grids)
  are live and stay, as does `inkMode` on images, which those cards read.
- The Type/Lettering rows (`TypeView.astro`) behind the Projects view.
- The Type/Lettering cluster (`typeCluster.ts`, `spiralCluster.ts`, its test,
  the grid's type view): no button reached it. The `type-lettering` tile class
  and category stay.
- The classic homepage at `/hello` (`ClassicHome.astro`). `/hello` now
  redirects to `/`.
- The portfolio's rolled-back gather animations (wall, paste-up, glide).
- The homepage's shelved "Currently" line and commission tickets, and their
  Studio fields.
- Two preview trials: the project mosaic on case studies and the collage
  fallback on About (now only the collage picked in Studio shows).

**Shipped from the preview** (Chris, 1 December 2026): the tidy opened piece
in Brand Identity, and the All view's tools - the layout searched and
frozen at build, size by proof, Studio's size and pin, `?for=` audiences,
`?add=`. Their preview flags are gone; live and preview now lay out the
same.

**Stylesheet.** `global.css` 11,051 → 8,821 lines: every rule whose classes
no remaining code can produce.

**Docs.** The pre-launch session logs and plans (`WORKLOG-overnight`,
`HANDOFF`, `PUNCH-LIST`, `IDEAS`, `STUDIO-STREAMLINE`,
`PRIVACY-POLICY-DRAFT`, `design-directions.html`). Kept: `README`,
`EDITING`, `CASE-STUDIES`, `SITE-BRIEF`, `docs/`.

### How phase 2 was checked

- The site built before and after, and every live page screenshotted at a
  desktop and a phone width with pictures blocked: identical, except the
  portfolio grid, whose order is dealt at random on every build
  (`orderTiles` in `lib/gridOrder.ts`). Both builds hold the same tiles
  with the same classes.
- A preview build, and the main pages of both builds in a browser: no script
  errors.
- Every build-check step, the production gate's own tests, a Studio build.
- None of the removed Studio types or fields held anything in the dataset,
  so Studio shows no unknown-field warnings.

### Phase 3 (15 December 2026): measured, almost nothing left

Re-ran the checks below over the whole repository (scripts, app code,
exports, stylesheets) before cutting anything.

- **Removed:** `scripts/stage4-drafts.mjs` (a one-shot whose workflow was
  already gone) and `scripts/lib/url-fields.mjs` (shared by a publisher and
  a test that no longer exist). 133 lines.
- **Scripts:** 180 files, 2 unreferenced (the two above).
- **App code files** (`src`, `studio`, `functions`, `demo`): every file is
  imported or named by another; the only one that is not is `studio/css.d.ts`,
  a type declaration the compiler picks up by itself.
- **Exports:** about 40 exported functions are used by nothing but tests
  (`layoutCluster`, `chooseBreaks`, `isOff`, `postPieces`, `tileGrid`,
  `getItemByNumber`, ...). Small wrappers, tens of lines in all.
  Left, since each is a tested seam.
- **Stylesheets:** 17 class names no source produces, from removed features:
  `pk-tray__send` (picks), `pf-btn--vote`, `ty-go`, `ty-view__closer`,
  `ty-view__project`, `work-section--full`, `work-section--two-up`,
  `work-section__text`, `work-video-caption`, `uc-stop--d1`, `uc-stop--d2`.
  About 100 of 9,400 lines, most inside selector lists shared with live
  classes. Left: each needs the before/after screenshot check below for a
  gain of about 1%. (The `om-*` classes are written by
  `scripts/optical-margins.mjs` into the built HTML, so they are live.)
- **Where the weight is:** about 53,000 lines of app code, 31% of the
  non-blank ones comments (left, as below); 33,000 lines of tests and build
  scripts; docs 9,800 lines of text plus 14 MB of screenshots and
  mockups (`docs/superpowers/specs`), which are the one place to trim for
  repository size.

### Click to edit (25 December 2026)

Studio's tab that loaded the preview site and jumped from a word to its field. The Pages tool types on the page itself, so
the tab, the overlay it put on the preview (`build-overlay.mjs`, `VisualEditing.astro`, `@sanity/visual-editing`) and its two
checks are gone. So are the invisible markers it hid in the preview's text, which broke filters, dates, layouts and word
counts there. The helpers that strip them (`src/lib/stega.ts`) stay for pasted text; the production gate still refuses the
overlay's files.

### Studio stage 1 (1 December 2026)

Chris's call, from the Studio overhaul design
(`docs/superpowers/specs/2026-12-01-studio-overhaul-design.md`). No field
and no document was removed, only things in the way:

- **Vision** (`@sanity/vision`): a developer's query console. Chris never
  opened it.
- **The Preview view beside forms** (`PagePreview`): Click to edit shows the
  same preview site, clickable. `pathFor` and `PREVIEW_URL` stay for the
  blog's Open preview button and the Open the live page action. The blog's
  "Preview beside" button went with it.
- **Fonts as a top-bar tool:** now inside Site settings (`FontsPane`).
- **The page-type badge:** projects and pieces now open in different lists
  and on different tabs, so it said nothing new.
- **Tags in the side list:** nothing reads them. The `tag` type stays in the
  schema, so stored tags are untouched. Stage 4 removes it after counting.
- **Studio deploys from `claude/**` branches:** unfinished work went to the
  live Studio. Only `main` deploys it now (`scripts/test-workflows.mjs`).
- **Retired page-builder blocks in the add menu** (full image, media + text,
  video, two-up, three-up, image + text): still rendered and editable where
  used, no longer offered. Stage 4 converts them to media rows.

### Studio stage 4 (2 December 2026)

Measured first, with a count that downloads no pictures
(`scripts/audit-field-usage.mjs`, `.github/workflows/field-usage.yml`).

- **Tags** (`tag` type): zero documents, nothing pointing at one, no purpose
  ever documented. Removed.
- **Empty everywhere, removed from Studio:** the two slow Sanity uploads for
  a hero video (`heroVideoFile`, `heroVideoWebm`). The site's code still
  reads them harmlessly. `heroVideoSrc` (the self-hosted R2 video link, for a
  hero or a piece that is a video) and `merchPlacement` (the manual fix for a
  mis-sorted merch tile) were removed too, then restored after the review:
  empty, but features Chris asked for.
- **Legacy fields hidden for good:** `body`, `servicesRendered`, `merchGrid`,
  `flyerGrid`, `processGrid`. Webflow-import leftovers: four projects hold
  content in them, and the site shows it on none (it draws them only for a
  project with no page-builder blocks). Their data is left in place, since
  clearing it would rewrite ~70 documents for no visible change; the backup
  holds it either way. The project page no longer draws them either (it did
  for a project with no page-builder blocks), so nothing reaches the site
  that Studio cannot show (`scripts/test-legacy-not-rendered.mjs`).
- **Retired blocks converted, as drafts:** six documents (Adelante Barbell
  Club, Hug a Mug, Chateau Seven, and the Collage, MS Paint and Video pages)
  had their full image, two-up, three-up, image + text and video blocks
  rewritten as media rows, as drafts for Chris to compare on the preview site
  and publish (`scripts/stage4-drafts.mjs`).
- **Kept:** film embed (live on Two Point Oh) and accent colour (Adelante,
  DumpStat).
- **The six retired block types, removed** once Chris had published the six
  conversions and the count read zero (drafts included): full image, two-up,
  three-up, image + text, video, and media + text. Gone from the schema, from
  the project, page and blog insert menus, from `Sections.astro`, and from the
  style guide's examples. `/image` and `/video` now insert a media row of one.

---

### Unused Rooms code (28 December 2026)

`src/lib/rooms/deck/boxes.ts` (a dealt page read as layout boxes, for hand pages; `deck/hand.ts` does not use it) and its
test, the old sketch path in `studio/tools/rooms/upload.ts`, and twelve wordings in `ui/copy.ts`.

---

### One-time content conversions (28 December 2026)

The stage 4 block conversions and the captions, credits and text-fix scripts, with their tests: each had run on the
published content (see `docs/refactoring.md` T6).

---

### Layouts tool leftovers (29 December 2026, refactoring S1)

Code only tests called since the Layouts tool was removed: the tool's state (`layoutsModel.ts` but for
`layoutLattice`, `removeBox`, `addPiece`), the string renderer and own type styles (`layout/render.ts`), `baseline.ts`,
`dealForPost.ts`, `postDeal.ts`, `dealDefaults.ts`, `exportCss.ts`, `toPost.ts`, `dragUnit`, `needsConfirm` and
`pinsKeepTaking` (`postLayoutOps.ts`), `postTextChars`, and `test-layout-browser.mjs`. Tests of live code that
needed made layouts build them in `scripts/lib/layout-fixtures.mjs`.

### Swiping between pages (29 December 2026)

Chris: "Swiping was an old idea. I don't need any more of it." `PageDeck.astro` (the drag, the left and right arrow keys
between pages, the neighbouring pages' prefetch, the sideways slide), `scripts/test-page-deck.mjs` and its workflow.
Kept: swiping inside strips and viewers, the portfolio's keys, and the phone's cross-fade with the sliding menu underline
on a link tap (now in `Layout.astro`).

### The privacy-policy loader and two hand-run scripts (29 December 2026, refactoring C8, C9)

The one-time loader of `content/privacy-policy.md` into Sanity, with its converter, test and workflow (the live page
had since been edited in the Studio, so running it would have put older words back), and `stress-rooms-sets.mjs` and
`tune-home.mjs`, run by hand only.

---

## Left on purpose

- **"More like this"** (`LIKE_ON` in `LandsView.astro`): shelved, off
  everywhere, but woven through the All view's layout code.
- **Section types with no content yet**: `statCalloutSection`,
  `achievementsSection`, `aestheticRangeSection`. Waiting on content, see
  `CASE-STUDIES.md`.
- **`Panorama.astro`**: a prototype rendered only on `/style-guide`.
- **Comments.** About a third of the source is comments, much of it
  history. Left as they are by Chris's call, including ones that mention
  code removed above.
- **Hand tools**: `delete-branch`, `inspect-pages-env`, `check-email-dns`,
  `verify-studio-deploy`, `find-asset`, `freeze-layouts`,
  `audit-alt-text`, `audit-entity-artifacts`, `trace-shapes.mjs` (it
  regenerates `src/data/shapes.json`).
- **Tests of code that still exists**, including the dispatch-only ones.

---

## Do not touch

Each is reached from a live page.

| File | Reached from |
|---|---|
| `src/lib/world.ts` | `LandsView` → the portfolio's All view, the homepage, `work/[slug]` |
| `src/lib/cluster.ts`, `clusterCard.ts`, `museumLabel.ts` | portfolio, up close |
| `src/lib/collage.ts` | about, collage |
| `src/components/Loupe.astro` | up close, about, collage |
| `contactValidation.ts`, `formFunnelValidation.ts`, `imageProxy.ts`, `pixelGeofence.ts` | the Functions in `functions/` |

---

## Checking again

Workflows: a push trigger whose `paths` list only the workflow and its own
script is a one-shot in disguise. Scripts: anything not named in
`package.json`, a workflow, `src/`, `functions/`, `studio/` or another live
script is unreachable. Styles: a class that appears in no source file once
comments and `<style>` blocks are stripped, and matches no dynamic pattern
(`foo-${x}`, `'foo-' + x`), can't be produced, and neither can a rule that
needs it.

Reachability is the easy half. Whether a thing is *finished with* is the
half a script can't answer.

## 1 Jan 2027: the Layout view's remove and type helpers

`removeContent`, `keysOf` and `textPatch` (`src/lib/layout/pageBody.ts`), left from the removed Layouts tool and used only
by their own checks in `scripts/test-page-body.mjs`. Found by the G2 check.
