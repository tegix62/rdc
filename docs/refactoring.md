# Refactoring

Started 2026-12-28 with Chris. The one list for this project: what is left to unify, shrink or fix, and what is done.
Read it before refactoring, and update it in the same commit as the work.

Also open: `docs/editor-feedback.md`, what gets in Chris's way when using the Studio (1 Jan), with causes and an order.

## Goals (Chris)

1. Unify as much as possible: one version of each part, used everywhere.
2. Shrink the code.
3. Fix what the reviews turn up.

Chris is a designer: write findings in plain words. Stay organized, lose nothing, finish each item properly.

Order: the Pages fixes, then R4, R5, R6, then the rest of Pages. The rest of Rooms waits but stays on this list.

Why (Chris, 28 Dec): the site does what he wanted it to. This is tidying, to stop parts leapfrogging each other. He
won't check each change by hand and will say when something is wrong, so `npm test` is the safety net: run it before
merging. Merge finished work soon, so new chats start from it.

## How to work

- Review an area first, without editing. Add what you find here. Chris picks.
- One item, one commit, pushed before the next, with the tests that cover it. Goldens stay identical.
- Refactoring changes nothing a person sees. If a fix does, say so to Chris first.
- Bugs and new features are not refactoring. Label them.
- Say how each finding is known: **checked** (the code was read a second time), **tested** (a throwaway test showed
  it), **read** (one reading), **suspected**.
- Before removing code, search its callers and tests. `DEAD.md` records earlier removals.
- Shared parts: `docs/ui-rules.md` (and its "Still in two versions" table).
- A push to a `claude/**` branch that touches `studio/` publishes the trial Studio
  (rumeau-design-co-trial.sanity.studio). It writes to the real content, so do not publish there what the live site
  cannot draw yet.
- The build tests read `dist/`: make it with `npm run build`, not `astro build`, which skips the rewrite steps.
- In a cloud session, before `npm test`: link the preinstalled Playwright and its core from `npm root -g` into
  `node_modules/`. The full run takes about 25 minutes.

## Size

Lines in tracked `.ts .tsx .js .mjs .astro .css` files, leaving out `public/`, `docs/` and `.min.` files.
At 59a18bc, plus two of the Pages fixes: **105,875**. `src` 43,633, `scripts` (mostly tests) 40,490, `studio` 19,822,
`functions` 852. Note the new total when a batch is done.
After P12, P13 and M1 to M5: **106,234**. It went up: about 110 of that is the two fixes and their tests, and the
shared parts of M3 to M5 (`PlusButton`, `PickedPiece.tsx`, `useDeals`) came out longer than the copies they replaced.

After T1, T2, T4, T6, P17, P18, R14, R15 and the dead stage editor: **104,066** (105,311 before them).
After R1 to R3, R11, R13, R17 and part of R12: **105,106** (104,070 before them). It went up: about 510 of the 1,040 is new
tests, and most of the rest is the three fixes (`uploadJob.ts`, `keptChanges.ts`) and the imports and typed props of the files
`Composer.tsx` was split into.
After overnight run 1 (29 Dec): **102,843**. After run 2: **101,237**.
After the visible half of R12: **105,286** (105,106 before it). Up by the new tests; the studio code itself is about even.
After the 29 Dec session with Chris (C7 to C9, F2 to F12, R7 to R10, P8, P9, S3): **100,532** (101,503 before it).

After M6 (30 Dec): **100,784**. Up by its new test (the two canvases came out even).
After M7 (30 Dec): **101,068**. Up by its new test (about 270); the studio code is about even (+17).

After E1, E4, E5 and E7 (1 Jan): **101,972** (101,757 before them). It went up: about 170 is new tests; the app code is
about 40 up, since the shared parts came out a little longer than the copies. Next in Chris's order: E3,
E2, then the old form (where the big cut is), then E8 and E10 with pictures first.

After E3 part 1 (1 Jan): **104,072** (103,225 on main before it). Up, because the old drawing still serves Home, posts and
the Blog page. It comes out with parts 2 and 3.

After E3 part 2 (2 Jan): **104,315** (104,085 with part 1 and main together, before it). The old post drawing and the Blog
page's list are gone; what was added is tests, about as many lines as they took away and more.

    git ls-files | grep -E '\.(ts|tsx|js|mjs|astro|css)$' | grep -vE '^public/|\.min\.|docs/' | xargs cat | wc -l

## Overnight runs (Chris, 29 Dec: unattended, large internal changes allowed, he sees them later)

**Finish line.** (1) Every area under "Not reviewed" has been read once. (2) Every item here is ticked, or marked
**needs Chris** (with the question) or **not worth it** (with why). (3) `npm test` passes, all is merged, and the summary
is written. If that is already so, say so and stop.

**Order.** Review what has not been read first (read-only, add findings as items here with a rough count of lines saved),
then the biggest safe cuts, then bugs.

**How.** One finding per commit, pushed. One piece of work at a time. Sonnet agents may do the work (Chris asked for them
on these runs). Start from the latest `main`. Each run stops starting new work after 4 hours and leaves nothing half done.
A run never waits for an answer: mark the item **needs Chris** and go on. Never delete or weaken a test to pass it, and
a line count is not a target.

**Allowed:** large internal changes. Changing how the Studio behaves to make two versions of the same job one, with before
and after pictures and a line in the summary.

**Off limits** (mark **needs Chris**): what visitors or clients see; anything that could send a client an email or show
them a draft or an unwatermarked sketch; writing to or deleting the Sanity content; switching on workflows or adding
schedules; new services or costs.

**Merging.** A run may merge its own work into `main` (a pull request, then merge) when the full `npm test` passes and
GitHub's checks on that commit pass. If anything fails, leave it on the branch and say so.

**Summary.** End by writing, under this line, at most ten lines: date, what changed, what to look at, what needs Chris.

- 29 Dec, two runs: all unread areas read, all merged. Code 105,286 to 101,237; test code shared; swiping between pages
  removed (Chris); two Rooms and Site tool bugs fixed. Then S7 (the password is out) and Pages' one Media choice.
- 29 Dec, with Chris: his answers recorded. Hidden portfolio layouts, the privacy tool and extra workflows out.
- Fixed: portfolio arrow keys, Enter, Shuffle and size buttons; pasted prices and weeks; long file lists and top notes;
  two devices on one draft; a Yes/No email on every change; Pages headings.
- Code 101,503 to 100,532 lines.
- Left: M6 and M7 (one tap rule and one drag across the two Pages canvases; riskiest, want a phone to hand), P16 and
  the rest of R12 (visible changes), T11 (one Safari-engine stall), posts taking a dropped file (a feature).
- Very big sets open at a side on Merch (T8, Chris 30 Dec). (About showing no collage is on purpose.)

## Two ways to do one job (30 Dec, Chris asked)

Old things still alive beside newer ones, as Chris would see them, most annoying first. Found by reading the code and the
published content (drafts not seen). Nothing was clicked or tried in a browser, so treat each as **read**. D3 and D8 have been done since, with tests.
Small: about one sitting. Medium: a few. Large: a project of its own.

**Start here next** (30 Dec, merged up to D3 and D8):

1. D10 and D11 are done (31 Dec).
2. ~~A post laid out in boxes ignored the alt text written on the picture itself.~~ Fixed 31 Dec (`test-asset-alt.mjs`).

Every D item is done (31 Dec).
Not yet checked by eye: that "+ Create" and search are gone in the real Studio. /video's words move to the middle
column on a computer only when a change to /video is published.

| # | What you run into | Which should win | What it still lacks before the old one can go | Size |
|---|---|---|---|---|
| ~~D1~~ | **Done 30 Dec** (not yet seen in the real Studio): captions, row headings, a picture's case study link, row shapes and changing a video's file are done in Pages; neither a picture in a row nor a video has a pencil. | | | |
| ~~D2~~ | **Done 31 Dec** (not yet seen in the real Studio): a Mosaic and a Gather are drawn in Pages as the site lays them out (`BlockTiles.tsx`), and their pictures or pieces are added, ordered, changed and taken out in the picture panel. A Mosaic caption and a Gather's heading, side and "open with the first" are still in the form (the pencil); the heading is not drawn in Pages. | | | |
| ~~D3~~ | **Done 30 Dec.** /video's words open in Pages as its first piece, as About, Blog and Contact do. Nothing on the site changes until a change to /video is published; then the words stand in the middle column on a computer. (Ms-paint was listed here by mistake: the site has no such page.) | | | |
| ~~D4~~ | **Not a problem** (31 Dec): Chris wants both, and Site already offers them: "This site's form" or "Another address". | | | |
| ~~D5~~ | **Done 30 Dec** (not yet seen in the real Studio): a post's card picture, excerpt, date, author and audio narration are in Page settings (`PostSettings.tsx`). | | | |
| ~~D6~~ | **Done 30 Dec** (not yet seen in the real Studio): video, homepage pin, magnifier scan and real width, black and white alternate and credits are in the Pieces panel (`PieceMore.tsx`). Edit stays, only because turning a piece into a case study (Page Type) is still in the form. | | | |
| ~~D7~~ | **Done 31 Dec:** the content was changed with `studio/migration/retire-old-fields-dec-2026.mjs` (Chris gave a temporary key), then the four blocks, the blurb and the old credit drawing were removed. | | | |
| ~~D8~~ | **Done 30 Dec** (not yet seen in the real Studio): "+ Create", search, and the plus in the forms lists are gone (`newDocumentChoices`, `StudioLook.tsx`). Left: the "Kept layouts" list in the forms. | | | |
| ~~D9~~ | **Done 31 Dec** (not yet seen in the real Studio): Collage and Portfolio show a still of the series and the grid above their pieces (`StillTop.tsx`), and the Collage heading is typed on the page. The still is not the grid's script: the shuffled order differs, video-only pieces and the All and Projects views are not drawn. | | | |
| ~~D10~~ | **Done 31 Dec** (not yet seen in the real Studio or on a phone): cover title, button words and headings, the Review and Refer lines, unsent questions and final file names are typed on the page (`specs/2026-12-31-d10-typing-on-the-page-design.md`). Left to the form: wording with a number in it. | | | |
| ~~D11~~ | **Done 31 Dec** (not yet seen in the real Studio or on a phone): grid button, add chooser, text boxes; then, to Chris's picks (`specs/2026-12-31-d11-rooms-controls-design.md`): a picked piece's row, Manage as a right-hand panel, arranging as two rows, held-finger and pointer dragging. What is still written twice: `docs/ui-rules.md`, "Still in two versions". | | | |
| ~~D12~~ | **Done 31 Dec:** "Video further down the page", "Upload through Sanity" (MP4 and WebM), the Alt text box on each use of a picture, and Hero Tile are gone, with the code that only they used. No published page or piece had any of them filled (drafts not seen). The site still reads an old per-use alt text where a picture has one (the style guide's do). | | | |
| ~~D13~~ | **Done 31 Dec** with D7: the old second set of credits is cleared. | | | |
| ~~D14~~ | **Done 31 Dec:** /merchfolio is gone; its address goes to Portfolio's merch view. | | | |
| ~~D15~~ | **Done 31 Dec** (Chris): posts answer the three taps as pages do, and the paragraph composer is on the live site. | | | |

Out of date above: the case study closing image is listed as a missing feature, but the site does not draw it (D12). Video
upload is no longer a reason to open the form for a video on a page: the picture chooser takes a video file.

## Two engines for one job (1 Jan, Chris asked)

The D list above was old beside new. This one is why things leapfrog: two or more pieces of code that do the same job and
are both in use, so each improvement has to be made twice. Found by **reading the code**; nothing was clicked. Since 20 Dec
the page editor changed in 19 commits and the post editor in 18, and 13 of those were the same commit made in both.

| # | What exists more than once | One way | Size |
|---|---|---|---|
| ~~E1~~ | **Done 1 Jan** (note below). ~~**Editing a page and editing a blog post:** `PageCanvas.tsx` and `PostCanvas.tsx`, each about 700 dense lines in one function. They share the parts (typing, dragging, plus, pictures) but each wires them up itself. | One editor; what a post has of its own (title, layout in boxes) plugs into it. How saved content looks does not change.~~ | |
| E2 | **The portfolio's two grids:** the All view (`LandsView.astro`) and the other views (`portfolio.astro`, `portfolio/rows.ts`) each have their own opening, closing, Shuffle, tile size and address. Arrow keys work only on the second. | Keep the two layouts, they are meant to differ. Share what a press does. | Large |
| E3 | **Pages redraws the site by hand:** `HomeFace`, `WorkFace`, `PostsFace`, `FormFace`, `StillTop`, `CaseTop`, `BlockFace` copy what the site's own files draw. Change the site and the editor is out of date. Rooms does not have this: its preview uses the client's own drawing code. | First a test that compares each piece in Pages with the site. Then share the drawing where a piece keeps drifting. | Medium for the test, Large to share |
| ~~E4~~ | **Done 1 Jan** (`src/scripts/open-one.ts`; note below). ~~**Mosaic and Gather on the site:** both open a picture among others, in two scripts. Escape works from anywhere for one and only from inside the block for the other; only Gather brings the opened picture into view. | One script for pressing, closing and Escape; each keeps its layout.~~ | | |
| ~~E5~~ | **Done 1 Jan** (`studio/tools/pop.ts`: all four close and find room one way; each keeps its shape). ~~**Small pop-up menus:** four of them (`BarPop`, `Chooser`, `ElementChooser`, `PopMenu`), each with its own way to close and to find room on the screen. | `BarPop`'s, the most complete.~~ | | |
| ~~E6~~ | **Done 1 Jan** (note below). **Choosing a project by its picture:** three (a picture's link, a piece's "belongs to", Home's projects), each looking different. Home's puts a box round the chosen one, which `ui-rules.md` forbids. | One picker, by picture and name, with search. | Medium |
| ~~E7~~ | **Done 1 Jan.** ~~**Typing Home's headings** has typing code of its own (`Line` in `HomeFace.tsx`); everywhere else uses `TypeWords`. | `TypeWords`~~ | | |
| E8 | **Settings panels:** pages, posts, a piece and a room each lay out their own. | One panel and one set of fields. Pictures to Chris first. | Medium |
| ~~E9~~ | **Done 1 Jan. Rooms on a phone and on a computer:** one layout bar, one plus, one Media, one tick, editing on the page on both (`composer/BlockPanel`, a sheet on a phone), one list of blocks (`BlockList`) and one set of settings for a block (`BlockSettings`). `PhoneLooks` and `PhoneBlockList` are gone. | | |
| E10 | **Buttons on the public site and in client rooms:** the main button, the portfolio's, the collage's, the password page's and the rooms' are each styled apart. | One button with a few sizes. Pictures to Chris first: visitors see it. | Medium |
| ~~E11~~ | **Done 1 Jan** (note below). **Colors written by hand** in about 150 places in the Studio's tools instead of from `look.ts`. | `look.ts` | Small |

- [x] E1 (1 Jan) Pages and posts are edited in one frame (`pages/canvas.tsx`) and a picked picture row has one set of
  buttons (`rowButtons`). On a post, a picture pressed in a row of several now has Change image, as on a page.
  `test-pages-both.mjs` says what both do. Still two, on purpose: how each draws, moves, resizes and saves, because the
  site draws pages in rows and posts in boxes. The `pages-posts` twin stays listed for that. Still different on a post:
  Remove takes the whole row, since a post picks the row and not one picture.
- [x] E6 (1 Jan) One picker, `studio/tools/WorkPicker.tsx`: each project or piece by picture and name, with search; the
  chosen one bold with a navy line (no box). A picture's case study link, a piece's Project (case studies first, then
  other pieces; pressing the chosen one again takes it off) and Home's projects (numbered) all use it.
- [x] E9 (1 Jan) One list of blocks for Rooms, `rooms/BlockList.tsx`, one row design on a computer and a phone, with
  `rooms/BlockSettings.tsx` behind an opened row and behind what is tapped on the page. A computer keeps each editor on
  show under its row. The rest (one layout bar, editing on the page on both) came with the Rooms rebuild.
- [x] E11 (1 Jan) Every hand-written copy of a shared color in the Studio's tools now takes its name from `look.ts` (250
  places written by hand in the Studio, now 77). Same values, nothing looks different. Added there, beside the palette:
  `FAINT` (light navy) and `GUIDE`. What is left are one-off colors (the drawing of the site's own page, the watermark)
  and `studio/components`, which belongs to the old form and its look.
- [x] E4 (1 Jan) Mosaic and Gather press, close and Escape through one script. **Needs Chris**, if wanted: they still
  differ in two small ways visitors could notice, kept as they were: Escape closes a Mosaic from anywhere on the page
  but a Gather only with the cursor in it, and only a Gather scrolls the opened piece into view. Should both do both?
- [x] **/portfolio downloaded 35 MB before anyone scrolled** (1440 wide; 20 MB at 390). Cause: `imagesLoaded`, which
  waited for every picture in the grid and so asked for all of them. Removed; now 13 MB and 16 MB, the rest as you
  reach them (`test-portfolio-loads.mjs`). What is left is big files, not code: some small animated pictures are
  0.6 to 1.4 MB each (the worst: a 300px moving WebP at 1.4 MB). Chris: smaller copies of those would halve it again.

- [ ] E3, part 1 of 3 (1 Jan): **case studies and ordinary pages** in Pages are now the site's own drawing
  (`pages/site/`: Astro's components run in the browser, in a frame nobody can press), with picking, typing and dragging on
  top. Nothing saved changed and visitors see no change. `test-pages-site.mjs` builds the same made-up pages into a site and
  compares every box, so an Astro update or a one-sided change fails; `test-pages-behaviour.mjs` does what Pages does by
  mouse and by finger, also in Safari's engine on GitHub. Astro calls running components in a browser experimental.
  Still the old drawing: **Home, blog posts, the Blog page** (parts 2 and 3) and the top of a case study (`CaseTop`). So
  nothing of it could be deleted yet and the twins stay listed: take each out with the part that removes its last use.
- [ ] E3, part 2 of 3 (2 Jan): **blog posts and the Blog page** in Pages are the site's own drawing too. A post is drawn by
  `components/PostArticle.astro`, which the post's own page uses, so there is one drawing; `PostsFace` and the post
  canvas's own words and pictures are gone. Nothing saved changed and visitors see no change. Left, on purpose: what the
  post page puts under a post (related work, more posts, email sign-up) is not shown; pieces on a post no longer glide to
  their new places; the first drag on a post never laid out still puts it on the grid, as before. Only **Home** and the top
  of a case study are still drawn by hand (part 3).
- The site's built CSS gives `:is()` more weight than the source says (`:-webkit-any`), so a post's words on a phone had
  space the source did not ask for. Now written out in `03-blog.css`. Anything Pages draws differently from the built
  site with the same rules is worth checking for this first.
- [ ] After Undo or Remove, the boxes Pages lays over the page can trail the site's redraw by a few frames.
  `stress-pages.mjs` now looks again before calling a piece covered.
- Two things part 2 got wrong first and now has checks for: the tint of a picked box on a post covered its words (the
  words are under everything Pages draws now, so a tint must be see-through), and controls inside a shrunk page shrink
  with it (a phone's Computer view is about a third: size them with `--px`).
- [ ] Random use in Safari's engine on a Mac, seen 2 Jan, not fixed: on a phone, `chateau-seven` (seed 35) can leave one
  piece covering another after Undo, Shuffle and an add; it does the same without part 2. Seed 51 once raised the
  browser's "ResizeObserver loop" notice on a post. Seeds 10 and 30 sometimes read a never-laid-out post's words box
  59px narrow just after opening, and right from then on.
- [ ] **Needs Chris:** the Blog page's opening line is grey on the live site and black in Pages, which draws it as an
  ordinary text block. The live page will turn black the first time the Blog page is published from Pages.
- [ ] **Needs Chris:** a button on a case study's navy band looks to get dark words on navy (`.work-band a` takes the
  band's color). Found while comparing; not changed, since visitors would see it.

### Keeping it from coming back

Advice in `CLAUDE.md` is not enough: nothing fails when a chat ignores it. These are quick tests, so they run with
`npm test` and on every push (the GitHub job `checks`, in `build-check.yml`). What each allows today is written in
`scripts/limits.json`.

- [x] G1 **One place only** (`test-one-place.mjs`, done 1 Jan). For a browser field, closing on a press outside, a drawn
  button, a color and sending a file, each Studio file that does it is listed with a count. A new one fails, naming the
  shared part. A count that drops must be written down, so the list only gets shorter.
- [x] G2 **Nothing left behind** (`test-nothing-left.mjs`, done 1 Jan). Fails on a file or export nothing uses (knip) and
  on new copy-paste (jscpd). Nine exports are listed that only tests use; 16 copied passages are listed.
- [x] G3 **Size** (`test-size.mjs`, done 1 Jan). Over the written number fails until the number is raised with a reason;
  more than 300 under asks for it to be lowered.
- [x] G4 **Twins** (`test-twins.mjs`, done 1 Jan). The pairs are listed in `limits.json`. A branch that changes one side
  only needs a commit line `Twin <name>: why`. Take a pair out when it becomes one piece of code (E1, E2, E3).
- [ ] G5 **Red means no merge. Needs Chris**, on github.com, in `tegix62/rdc`:
  1. Settings, then Rules, then Rulesets, then "New ruleset", then "New branch ruleset".
  2. Name: `main needs checks`. Enforcement status: Active.
  3. Target branches: Add target, "Include default branch".
  4. Tick "Require status checks to pass". Press "Add checks", type `checks`, pick it. Leave "Require a pull request"
     unticked. Leave "Restrict deletions" and "Block force pushes" ticked.
  5. Create.
  One thing stops working after this: the "freeze layouts" button (`freeze-layouts.yml`) pushes straight to `main` and
  would be refused. Until it is changed to use a branch, switch the ruleset to Disabled before pressing it, then back.
- [ ] G6 (found doing G5) `freeze-layouts.yml` should put its result on a branch and merge it once the checks pass.

## Backups (1 Jan, Chris asked)

- [x] What lives in Rooms was backed up nowhere. Now `Back up Rooms`, weekly, locked with a password
  (`docs/rooms-backup.md`, `test-backup-rooms.mjs`). **Needs Chris** before it works: the password secret and two
  permissions on the Cloudflare token (steps in that file). Not yet run against the real Cloudflare.
- [ ] **Needs Chris.** The weekly content backup (`backup-sanity.yml`) uploads its file unlocked, and in a public
  repository anyone signed into GitHub can download it, drafts included. Locking it with the same password is small
  (its check, `check-backup.yml`, would unlock it first).

## Pages

Reviewed 2026-12-28, not every file. All seven were handed to a fix run the same day and are done.

- [x] P1 Text beside a picture: the form now takes the big heading and quote (5448673).
- [x] P2 Lists and headings beside a picture measured on a computer too (7042bb2).
- [x] P5 (15c545b) A post's video poster upload can wipe words typed meanwhile (`PostCanvas.tsx` `changePoster`).
- [x] P3 (6b215c5) Text block heading drawn bigger than on the site. Chris: shrink Pages to match the site.
- [x] P6 (cae4535) One shared piece for drawing typed words (pages, posts, case study top).
- [x] P4 (e7dc4c7) Show captions and row headings; an Edit button on a picked picture.
- [x] P7 (cf1a251) Remove the old single-paragraph typing left in `src/lib/builder/edit.ts`.

Second review, 2026-12-28, the skipped files (items tested in a stand-in Studio, not a real phone):

- [x] P12 Bug: a Shuffle thumbnail on a page or case study brought back the old words and pictures. Now it changes only
  the arrangement (which pictures share a row, where each box stands), as on posts; thumbnails are drawn that way too.
  Chris, 28 Dec: keep old thumbnails. `shuffle.ts` `redeal`.
- [x] P13 Bug, fixed with M1: on a post, Undo moved the pick to another piece, and Delete removed that one.
- [x] P14 Shuffle's thumbnail history was written twice; now one (`useDeals` in `pages/DealsStrip.tsx`). The rules that
  differ stay: a page keeps hand moves in the thumbnail taken last, a post's thumbnails stay as made.
- [x] P15 Setting a picture and building its address were each written twice. Now `newPicture` and `setImage`
  (`src/lib/builder/edit.ts`) and `cdnSrc` (`pages/Pictures.tsx`), for Pages, posts, Pieces and Site.
- [ ] P16 (text boxes done 31 Dec) The site button and height watching are each drawn several times (read). Small;
  visible size shifts.
- [x] P17 Shuffle no longer builds a `measure` it never used.
- [x] P18 The notes in `PageCanvas.tsx` now say what a tap does, and that bold and italic are typed on the page.

Merging the two canvases, in order (`test-pages-tool.mjs` for each, `test-post-layout-view.mjs` for post steps,
goldens throughout):

- [x] M1 Posts remember picks by piece (P13).
- [x] M2 Share the picture helpers (P15).
- [x] M3 Share the "+" button and add menu (`pages/Plus.tsx`: `PlusButton`, `PlaceHere`; the menu, `Chooser`, was
  already one).
- [x] M4 Share a picked piece's buttons, and placing the Button, Embed and video fields (`pages/PickedPiece.tsx`;
  pictures at 1440 and 390 identical before and after).
- [x] M5 One Shuffle history, with P12 fixed (P14).
- [x] M6 One rule for click, tap, tap again and Shift (30 Dec): `pages/taps.ts`, used by both canvases; nothing a
  person sees changed. `test-pages-taps.mjs` pins it on both, computer and phone (run it for M7 too).
  For M7: presses and drags are as they were. A post on a computer picks on the press (`begin`), a page when the
  press is let go (`endDrag`). A case study's top (`CaseTop.tsx`) has its own press rule and was left.
  Where pages and posts differed (words that cannot be typed, an empty picture with something else picked on a phone,
  Shift on a wide touch screen), posts now do as pages do (31 Dec, D15).
- [x] M7 One drag (30 Dec): `pages/carry.ts` follows the hand, scrolls at the screen's edges and puts the piece down,
  for both canvases; `pages/edgeScroll.ts` is folded into it. Nothing a person sees changed. `test-pages-drag.mjs`
  pins the gesture on both, mouse and finger. Picking up was already one (`hold.ts`). Geometry, resizing, phone
  reordering and saving stay each canvas's own. Where pages and posts differ, all kept:
  Those five were made the same, and the three bugs below fixed (Chris, 30 Dec): a finger moves 6px on both; a release
  never heard, leaving the page and Escape give the drag up; a phone keeps the piece picked after a drop; scrolling
  under a still hand counts as moving.
- [x] Bugs found by M7, fixed 30 Dec: a second finger does nothing; Escape stops a drag; on a wide touch screen a swipe
  scrolls and a held finger carries (in a stand-in Studio, not yet a real touch screen).

Stays separate on purpose: rows and boxes geometry, resizing, phone reordering, how each saves.

Not in that run:

- [x] P8 Bug, fixed: on a light panel Pages drew headings black; they are navy, as on the site.
- [x] P9 Bug, fixed: in phone view a heading inside body text took a 24px line, not the site's 19.2px
  (both in `test-pages-tool.mjs`).
- [x] P10 Not reproduced (29 Dec): the post grid's rows grow with their content; long captions added to the built
  test post stayed in their boxes at 1440, 1100, 900 and 390.
- [x] P11 Captions stay gray, as the site draws them (Chris, 28 Dec); noted in `docs/ui-rules.md`.
- [x] A picture or video file dropped on a post works as it does on pages (31 Dec; `sendFile` in `Pictures.tsx` is the
  one way in for both; `test-pages-media.mjs`).
- [x] `rows.ts`, `words.ts`, `TypeWords.tsx`, `DrawnWords.tsx` reviewed (29 Dec); see below (S4, S6).
- Missing features before the old form can go: adding Stat callout, Achievements, Icon tray and Video hero; the
  case study closing image.
- h2 and h3 look the same on the site (Chris, 29 Dec: leave it). Also the case study summary and credits now take headings,
  lists and quotes (they were limited to bold, italic, link).

## Rooms (waiting)

- [ ] The standalone Rooms page (`/rooms-admin/`) has no "From your site": its `sanity` is a stand-in that reads nothing.
- [ ] A deck's upload panel has its own words for "pictures", but the selection bar still says "sketch" (Jump to sketch).

- [x] 1 Jan 2027: one way to lay pictures out (`src/lib/layout/mixSet.ts`) for sketches, mood boards and boxes placed by hand; the eight Sets,
  the Browse hint and the phone looks panel are gone from the Studio. Spec: `docs/superpowers/specs/2027-01-01-rooms-play-present-design.md`.
- [ ] The old ways (`inside`: dealt, grid, cluster, gather, large, browse, and the `media` block) are kept only to draw updates already sent.
  They can go once no sent update uses them: count them in the live data first.

Reviewed 2026-12-28 in three parts. No way was found for a client to see another's room or an original sketch (the
watermark is applied in the browser, and the server trusts it). Nothing was tried on a real phone.

First:

- [x] R1 Sketch upload stops when its panel leaves the screen: another tab, block or update (tested).
  Fixed: the upload runs in `uploadJob.ts`, one per place; the panel only shows it (`test-rooms-upload-leave.mjs`).
- [x] R2 Mood board picks vanish on a slow connection (tested). Fixed: picks show at once, each change is made to the
  picks as they are by then, and saves go one after another (`test-rooms-board-picks.mjs`).
- [x] R3 Typed words lost: turning the phone while typing, "What they said" (tested); a failed draft save then a
  reload (read). Fixed: a box taken away hands its words over; new things being typed and unsaved changes are kept on
  the device (`keptChanges.ts`), and never go over newer saved ones (`test-rooms-typed-kept.mjs`).
- [x] R4 (27e6a8d) "Paid" carries over when the shared pay link changes (checked). `store.ts` `getPaid`, `setPaid`. Small.
- [x] R5 (ecf439f) An unreadable save request can clear a contract link and signed date (checked). `adminRoutes.ts` `body`.
  The same pattern in mark signed, mark paid, settings, mood board anchors, moving a note off a draft (read). Small.
- [x] R6 (2f0c5ed) A date typed without a year takes this year, so "Jan 5" typed in December is in the past (checked).
  `looseDate.ts`. Small.
- [x] R7 Bug (fixed, 29 Dec): pasted scope read "Weeks 2-3" as no week or week 2 alone, and kept prices with no
  currency sign ("Total: 1,200", "Deposit of 750", "50% due") as deliverables (`test-rooms-scope-paste.mjs`).
- [x] R8 Bug, fixed: on the computer pages a long final-files list was cut off and a long top note vanished when the
  update had no words of its own. The list now runs over as many boxes as it needs ("Download all" once, under the
  last); the note follows the cover like an update's words. Measured in Chromium, both window shapes
  (`test-rooms-deck-compose.mjs`).

Later:

- [x] R9 Bug, fixed: a phone and a computer could overwrite each other's draft. An open update now reads itself again
  when you come back to that screen, and Undo starts afresh if something had changed (`test-rooms-typed-kept.mjs`).
  Left: typing on both at the very same moment, the last save still wins.
- [x] R10 Bug, fixed (Chris, 29 Dec: one email per question per 10 minutes): every change of a client's Yes/No sent an
  email. A change inside the 10 minutes is saved and sends nothing, so the last email can be behind the room
  (`test-rooms-client.mjs`).
- [x] R11 The client's room and the preview are assembled by two near-copies (read). Now one reading and one cut to
  the given updates (`readRoom`, `roomWith` in `clientRoutes.ts`); the differences about drafts, picks and contract
  links are on purpose and pinned in `test-rooms-view.mjs`.
- [ ] R12 Two or more versions of: dragging (the preview's),
  hand arranging, stage editor (read). Show Chris pictures before visible changes.
  - [x] The dead stage editor in `WordsPanel.tsx` is removed (both places passed `noStages`; stages are edited from
    the header). The rest of R12 is open.
  - [x] The three browser drags in Rooms (blocks, sketches, mood board picks) are on the shared `studio/tools/useDrag.ts`
    that Pages uses: the piece follows the pointer and works by finger (held still a moment; a swipe scrolls). Blocks are
    picked up by the grip. `useDrag.ts` gained scrolling when held near an edge (every place), and, for the blocks' tall
    cards, the one under the pointer giving up its place, as before (`test-rooms-drag-order.mjs`). `useNativeDrag.ts` is gone.
  - [x] Bug: "Room details", "Words and look" and "Close / turn off" were grey browser buttons on a computer; now the
    shared button, like their neighbours (`test-rooms-desktop-header.mjs`).
  - [x] "Words and look" chooses the grid and the way sets sit with the composer's picture buttons (`GridAndSets` in
    `LayoutBar.tsx`), so it has Browse too (`test-rooms-words.mjs`; a browse default: `test-rooms-contract.mjs`,
    `test-rooms-deck-browse.mjs`). Type and "Pictures on their own page" stay lists.
  - [x] On a phone the block lists in "Words and look" (running order and setups) are the composer's `PhoneBlockList`
    (`test-rooms-phone-room.mjs`).
  - [x] Phone "Arrange this page": checked with real touch events (Chromium, not a real phone), the big blue grips do
    resize and move the box, so they stay (`test-rooms-phone-layout.mjs`). They do cover much of the small page; Chris
    to say if the buttons alone are wanted. Chris, 29 Dec: keep the grips.
  - Page thumbnails and the Phone preview's blocks now drag as Pages' things do, and arranging on a phone is two rows
    of icons (31 Dec, D11). Left as they are: moving and resizing boxes by hand.
- [x] R13 `Composer.tsx` does everything; split after R1 to R3 (read). Now `Composer.tsx` holds what is on the screen,
  and `rooms/composer/` the update read and written (`useUpdate`), the form (`FormPane`, `blockEditor`, `Setups`), the
  preview (`PreviewPane`, `pageEdits`) and sending (`send`). Code moved; behaviour unchanged.
- [x] R14 Unused code removed: twelve wordings in `ui/copy.ts`, the sketch path in `upload.ts` (sketches go through
  the upload panel), the `disclaimer=""` two drop zones passed for nothing, `deck/boxes.ts` and its test.
- [x] R17 Video, quote, files and "next" are sized twice in `compose.ts` (read). Now once, for dealt and hand pages.
- [x] R15 A stage a client once opened can be removed (bug): the record of who opened it goes with it. `store.ts`.
- [x] R16 (c006bdf) A closed room shows no mood board (Chris, 28 Dec).

## Portfolio

Reviewed 2026-12-29 (read only). The browser tests of this page are all "live" (they open the deployed preview), so
`npm test` covers only world, gather and cluster logic: run the live ones against a local build before changing it.

- [x] F1 The old Type/Lettering view could never open: `typeCluster.ts`, `spiralCluster.ts`, its test, styles and
  wiring removed. About 890 lines (checked).
- [x] F2 `?v=rules` and the tuning knobs no caller passed, removed from `lands()` (Chris, 29 Dec). 1,450 layouts
  identical before and after.
- [x] F3 `world.ts` `heights2` and `caves` layouts removed. World output and the built page's layouts identical.
- [x] F4 `?mode=heights` and `?mode=biomes` removed (Chris, 29 Dec). 1,450 layouts and the normal layout's checks
  identical before and after.
- [x] F5 The opened-set-with-card path, which the page never ran, removed with its own checks. The page's layouts are
  identical before and after.
- [x] F6 `sticky` in `searchWorld`, the unheard `pf-pane` event and stale comments removed; world output and built
  layouts identical. `tune.varyWidth` stays: the finding was wrong, the page's phone layout passes it and it changes
  the result.
- [x] F7 Written twice, now once: the Lands grid sums (`landsGrid`), the video player (`videoPlayer` in `gridVideo.ts`),
  `putBack()`, `touches`/`touching` in `world.ts`, "what kind is this tile" (`tileKind`). Computed styles and boxes on
  /portfolio and / identical at 390 and 1440, world output identical; the page script re-checked on 29 Dec by running
  the new one on the old page (same results). Left: the play button and its place-keeping in the two players (they
  differ), and the gathered set's own reorder, which also places a card.
- [x] F8 Bug (fixed, Chris, 29 Dec): the arrow keys were taken on every view, and Alt+Left swallowed. Now only while the
  tiles are showing and no modifier is held (`test-portfolio-keys.mjs`).
- [x] F9 Bug (fixed, Chris, 29 Dec): Enter followed the first link in the tile, on 13 tiles a collaborator's site. Now it
  does what a click on the tile does; the end tile's button still follows its link.
- [x] F10 (not reproduced) Bug: clicking a piece with no project while a project is open leaves pieces and order behind (read).
  Tried on the live site, 29 Dec: closing put all 147 tiles back exactly. Not reproduced.
- [x] F11 Bug (fixed, Chris, 29 Dec): closing a piece put the old order back over a Shuffle. Shuffle now closes the
  piece first (`test-portfolio-open.mjs`, run against a build or the preview).
- [x] F12 Bug (fixed, Chris, 29 Dec): with a piece open on a wide screen, the smaller button did nothing. The limit now
  doubles with the columns (same test).

## Studio outside Pages and Rooms, and the last Pages files

Reviewed 2026-12-29 (read only): `rows.ts`, `words.ts`, `TypeWords.tsx`, `DrawnWords.tsx`, the Pieces and Site tools,
shared tool parts, most of `studio/lib`. Schema types were only partly read; the old form was left alone.

- [x] S1 Leftovers of the removed Layouts tool, used only by tests, removed (see `DEAD.md`): 675 lines of code and
  513 of tests. Stayed: `layoutLattice`, `removeBox`, `addPiece` (the Pages tool adds and takes out post boxes), ink,
  grey, site type styles and placeholder words in `layout/render.ts`, the `layout` and `latticeDef` schema types,
  `buildLattice`. Also left, not looked into: the `textChars` option of `measureDom.ts`, which nothing passes now, and
  `forPost` in the save format (saved layouts may hold it).
- [x] S2 Site tool: adding one and typing in it (`addItem`) and the case studies by title (`caseStudies`) written once,
  in `site/ctl.ts`.
- [x] S3 A picture's size is read from its asset name by one helper (`src/lib/assetSize.ts`) in the nine places that
  only want width and height. The places that rebuild the whole address (id and file type) keep their own reading.
- [x] S4 `newKey` for blocks and pictures written once (`blocks.ts`); `listCss` folded into its one caller (same CSS).
- [x] S5 Bug: changing a result's number in place in the Site tool doubled the words after it ("30% Increase+
  Increase", tested). The number box now holds only the number (`test-site-tool.mjs`). Worth a look: any result on the
  site that already reads doubled.
- [x] S6 Fixed (29 Dec): in the Rooms preview, three clicks swallowed the paragraph break. `TypeWords.tsx` now selects in the typed words' own document.
- [x] S7 Security, not refactoring: the video upload password is built into the public Studio's code, so anyone who
  reads it could upload to the video store (read; the built code was not inspected). Chris, 29 Dec: keeps uploading by dragging a file in; replace the password with a check
  that the person is signed into the Studio.
  Step 1 (#181): the upload accepts a sign-in. Step 2 (29 Dec): the Studio sends it, and no longer holds the
  password. Step 3 (29 Dec): the function no
  longer takes the password; live at the next site publish. Chris deletes the two stored secrets.

## Styles, schema and scripts

Reviewed 2026-12-29 (read only, styles and test bodies by script and sample). `uc-stop--d1`/`d2`, listed in DEAD.md as
unused, are live (`portfolio/up-close.astro` builds them): keep their rules.

- [x] C1 Styles for retired block types and other classes nothing makes (`06-case-study.css`, `08-media.css`,
  `01-base.css`, `16-plain.css`, `05-portfolio-grid.css`). About 250 lines (checked for the main classes). Removed;
  computed styles of every element on every built page identical at 390, 600 and 1440.
- [x] C2 Phone styles overridden later in the same block (`05-portfolio-grid.css`, `02-site-chrome.css`). About 45
  lines (checked values, not on screen). Removed; computed styles identical on every built page at 390, 600 and 1440.
- [x] C3 Unused "optional" video mode in `videoFields.ts` removed; the summary's and credits' rich text in
  `caseStudy.ts` written once (`richText`). The compiled schema is identical before and after.
- [x] C4 `buildTo` in `scripts/lib/bundle.mjs` now makes the cache folder and bundles, in 45 scripts and
  `scripts/lib/pages-tool.mjs`; same esbuild settings and folders, same ok/FAIL counts before and after. About 250 lines.
  Left, they differ: `test-row-drag`, `test-row-miniature`, `test-studio-logo` (write an entry file first),
  `test-layout-section`, `test-page-addresses`, `test-images`, `test-studio-lib`, `lib/load-schema` (other folders or
  settings), the ones that bundle in memory, the `build-*` scripts, and `audit-gather` (opens the preview site).
- [x] C5 35 tests now use `scripts/lib/check.mjs`; same ok/FAIL counts and exit codes before and after, and each exits
  non-zero with the helper forced to fail. Left, their `check()` compares two values and prints its own way:
  `test-images.mjs`, `test-portfolio-filters.mjs`, `test-markdown-to-portable-text.mjs`, `test-optical-margins.mjs`,
  `test-pixel-geofence.mjs`.
- [x] C6 The Rooms browser start-up (`openDemo`, `openDraft`) is in `scripts/lib/rooms-demo.mjs`, used by 20 tests; same
  checks and results before and after. Left, they start differently: baseline, connection, demo, desktop-header, hand,
  menu, phone, picks-client, send, type-on-page, typed-kept.
- [x] C7 Seven by-hand live checks were copies; now one, `test-live.yml` ("Run one check on the live preview"), with a
  drop-down (Chris, 29 Dec). The loupe, trials and tile-upgrade ones stay: they push pictures or run on a push.
- [x] C8 The one-time privacy policy loader, its converter, test, file and workflow removed (Chris, 29 Dec). The live
  page was newer than the file (1 Dec against 18 Aug).
- [x] C9 `stress-rooms-sets.mjs` and `tune-home.mjs` removed (Chris, 29 Dec), with the data the second one was fed.

## Not reviewed

- [x] Portfolio (`src/pages/portfolio.astro`, `src/scripts/portfolio/`, `src/lib/world.ts`).
- [x] Site styles (`src/styles/parts/`).
- [x] Tests and build scripts (`scripts/`): a large share of the code, and slow to run.
- [x] Studio outside Pages and Rooms: Pieces, Site. The old form is to be removed, not tidied.
- [x] `schemaTypes/`, only partly read.

## Tests and build scripts

Reviewed 2026-12-28 by reading only; nothing was run, so no times are measured and no test is known to fail.

- [x] T1, T2 One test command: `npm test` (`scripts/test.mjs`) finds every `scripts/test-*.mjs`; `-- quick`, `-- rooms`,
  `-- pages`, `-- layout`, `-- live`, or part of a name. Blank pictures on every run. `build-check.yml` now runs all the
  quick and build tests through it, so a new one cannot be left out. Run once on 28 Dec: all 112 quick, 43 browser and 7
  build tests pass.
- [ ] T8 Live tests that failed against the preview site. Looked at again 29 Dec, run against a build of this code:
  - Fixed: `test-gather-reopen` "could not be opened" was the test (it clicked a video piece's play button);
    `test-trials` had a check from before the museum labels shipped; `test-page-deck` went with swiping.
  - `test-world-page` passes on a local build: its two preview failures belong to that site's state.
  - `test-merch-view` fails 6 layout checks (merch against wordmarks, rows beside a shirt, wordmarks together), and
    how many moves with the order a build happens to deal the tiles in; so does one row check in `test-shared-gather`.
    Compare two builds only with the same page. Chris: yes (30 Dec). Fixed 30 Dec (bug, seen on Merch):
    rows beside a shirt opened left or right now fill it, and on a phone two or more wordmarks keep their own
    smaller row. A set with more than 20 other pieces
    (DumpStat) opens at the nearer side, not the middle (Chris, 30 Dec).
  - `test-loupe` now looks at the magnifier on `/collage` (it opened preview pages the site no longer has) and passes
    there, computer and phone. About shows no
    collage on purpose (Chris, 30 Dec), so the test no longer looks for one there.
- [x] T9 18 browser tests are in no workflow. **Not worth it:** they pass, `npm test` runs them before every merge, and
  adding them makes every GitHub run longer.
- [x] T3 Browser tests run one after another and pause for fixed times. **Not worth it for now:** running them side by
  side risks the safety net turning flaky, and it saves only waiting.
- [x] T4 The Rooms demo start-up is one (`scripts/lib/rooms-demo.mjs`) and so is `check()` (`scripts/lib/check.mjs`).
  Left: a few tests with their own shape of check (they compare two values, or end differently), and the start-ups
  that wait for a closed room.
- [x] T5 The seven one-off `screenshot-pages-*.mjs` compare scripts are removed (923 lines; in git history).
- [x] T6 The one-time conversions and their tests are removed (stage 4, captions, credits, text fix; in git history).
  Checked on the published content, 28 Dec, read only: no retired block types, no plain-string captions, no HTML
  entities or em dashes in the fields the text fix covered. Drafts cannot be seen that way; the site still draws old
  captions and old credits.
- [x] T10 Done 31 Dec with D7. Was: three case studies (`dumpstat`, `adelante-barbell-club`, `hug-a-mug`) have the new Credits filled and still
  hold the old `credits` / `principalType` fields (checked). The site shows only the new one. Once no document holds
  the old fields, the old-credits drawing in `credits.ts` and `work/[slug].astro` can go.
  Chris, 29 Dec: leave for now.
- [x] T12 On a fresh checkout nine Rooms tests failed until the demo page was built. `test.mjs` now builds it once, before
  the first test that opens it.
- [ ] T11 `test-rooms-deck.yml` fails now and then on GitHub. `test-rooms-hand.mjs` part fixed 29 Dec: a test race, not a
  product fault. The preview and the page rail are two frames that load on their own, and the test waited only for the
  preview, so it could read an empty rail ("Try another" with 0 pages, "right after the cover" with no keys, "shows its
  boxes - 0"). Known because the GitHub logs show the empty rail, delaying the rail by 1.5s reproduced the failure, and the
  fixed test passes with that delay (Chromium, also 6 copies at once). Open: in `test-rooms-deck-browser.mjs` WebKit
  sometimes times out while the demo starts (the 120s wait for its `fetch`, or the wait for a room button, 28 and 29 Dec);
  cause not looked into.
- [ ] T13 (1 Jan) Against a fresh build, old and new alike: `test-gather` (2 checks, "the dealt order") and
  `test-gather-reopen` (4, hug-a-mug reopens differently) fail. In a cloud session the build also takes drafts, so
  `test-redirects` fails there on a draft post; on GitHub it passes.
  1 Jan: `test-portfolio-loads` also fails in a cloud session (1 picture at 1440 and a few at 390 fetched early) with
  `src` and `public` the same as `main`. It passes or fails with what the build holds; cause not looked into.
- [ ] T7 `audit.yml` stays switched off (28 Dec: Chris unsure, so nothing changes; it costs nothing while off). It
  would run every six hours and on every code push; its picture weights would be wrong with blank pictures. If an audit
  is wanted, make it run only on request first. It names a script that is gone.
