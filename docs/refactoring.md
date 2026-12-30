# Refactoring

Started 2026-12-28 with Chris. The one list for this project: what is left to unify, shrink or fix, and what is done.
Read it before refactoring, and update it in the same commit as the work.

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

1. The rest of D1: the link button on a picture, then row shapes. Show Chris pictures before building anything new
   (`docs/ui-rules.md`).
2. Then D5 and D6 (the fields that still send him to the old form), then D2 (large).
3. Small ones that fit anywhere: D7, D12, D13.

Ask Chris before doing: D2 (which of the four other blocks to keep), D4 (Tally or the built-in contact form), D12
(is Closing image coming back), D14 (is /merchfolio still sent to anyone), D15 (the three tap cases).
Not yet checked by eye: that "+ Create" and search are gone in the real Studio. /video's words move to the middle
column on a computer only when a change to /video is published.

| # | What you run into | Which should win | What it still lacks before the old one can go | Size |
|---|---|---|---|---|
| D1 | **Edit in Pages still throws you into the old form** for a picture row's cell shapes, and a video's pencil is still there. Captions, row headings and a picture's case study link are done in Pages (30 Dec, not yet seen in the real Studio). | Pages | Row shape choices (or decide they go); check what a video's form holds that Pages does not, then drop its pencil. | Small |
| D2 | **Mosaic and Gather are in the plus menu, but you fill them in the old form.** Same for Stat callout, Achievements, Icon tray and Video hero, which the plus cannot add at all. | Pages | Adding and ordering pictures on a Mosaic and a Gather; typing in the others, or retiring the ones you no longer want (only Achievements is on a published page, once). | Large |
| ~~D3~~ | **Done 30 Dec.** /video's words open in Pages as its first piece, as About, Blog and Contact do. Nothing on the site changes until a change to /video is published; then the words stand in the middle column on a computer. (Ms-paint was listed here by mistake: the site has no such page.) | | | |
| D4 | **The contact form you edit is not the one visitors get.** /contact forwards to Tally, while Pages and Site let you word the built-in form. | Your call | If the built-in one: send a test through it first, then clear the Tally address in Site. If Tally: take the form and its words out. | Small (Tally wins: Medium) |
| D5 | **A post's card picture, excerpt, date, author and audio are only in the old form.** Page settings shows just the header picture, category and description. | Page settings | Those five fields (or fewer, if you drop some). | Medium |
| D6 | **A piece's Edit button opens the old form** for its video, magnifier scan and real width, hand-drawn alternate, pin to homepage and credits. | The Pieces panel | Those fields in the panel; video upload can reuse the Pages one. | Medium |
| D7 | **A case study's search wording is written in three places:** Description in Page settings, plus "Search blurb" and the summary in the form. The blurb also shows on the page when there is no summary. | Page settings' Description, with the summary as the fallback | Copy blurbs into the summary where there is none, then drop the blurb. | Small |
| ~~D8~~ | **Done 30 Dec** (not yet seen in the real Studio): "+ Create", search, and the plus in the forms lists are gone (`newDocumentChoices`, `StudioLook.tsx`). Left: the "Kept layouts" list in the forms. | | | |
| D9 | **Some Pages entries do not look like the page.** Portfolio, Merchfolio and Collage draw their grids or series outside Pages, so what you see while editing is not the live page. | The live page | Draw those parts in Pages, at least as a still; headings typed on the page. | Medium |
| D10 | **Rooms: words are typed on the page and also in the form beside it.** | Typing on the page | Cover title, button words, files, links and questions can't be done on the page yet. | Large |
| D11 | **The same controls look and act differently in Pages and Rooms:** picking a grid, the small add chooser, a picked piece's buttons on a phone, the settings panel, text boxes, dragging, arranging by hand on a phone against a computer. | One part each (see `docs/ui-rules.md`, "Still in two versions") | Already R12 and P16. Show pictures first. | Large |
| D12 | **Fields that do nothing or duplicate a newer one, still in the forms:** Closing image (the site has it switched off); "Video further down the page" (the Video piece); "Upload through Sanity" MP4 and WebM (the video store); per-picture Alt text (the picture's own); "Hero Tile" (Size in Pieces). None of these is filled on any published page or piece. | The newer one | Delete the fields. For Closing image, say whether it is coming back. | Small |
| D13 | **Two sets of credits** on three case studies (T10; two found published). | Credits | Clear the old fields, then remove the old drawing. | Small |
| D14 | **Two merch pages for visitors:** /merchfolio (linked from nowhere) and Portfolio's merch view. | Your call; probably Portfolio | Whether you still send anyone the /merchfolio link. | Small |
| D15 | **Pages and posts still answer a tap differently** in three rare cases (the questions under M6). Posts on the preview also set their paragraphs differently from the live site (a trial waiting on you). | Pages' way; you judge the trial | Your answer. | Small |

Out of date above: the case study closing image is listed as a missing feature, but the site does not draw it (D12). Video
upload is no longer a reason to open the form for a video on a page: the picture chooser takes a video file.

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
- [ ] P16 Text boxes (40 and 44px), the site button and height watching are each drawn several times (read). Small;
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
  Where pages and posts differ, both kept:
  - Words that cannot be typed where they stand: on a post one click (or one tap in Phone view) opens the form; on a
    page it only picks them, and a double click (or two quick taps) opens the form.
  - On a phone with something else picked, tapping an empty picture box: a post opens the pictures; a page only picks
    the box (its Image button still opens them).
  - Shift on a touch screen as wide as a computer (a tablet with a keyboard): a page adds to the pick; a post picks
    only that box.
  Questions for Chris (not fixed; bugs or on purpose?): should the three above be the same on both, and which way?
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
- [ ] A picture or video file dropped on a post does not work, as it does on pages (read: `PostCanvas.tsx` takes no
  drop; a missing feature).
- [x] `rows.ts`, `words.ts`, `TypeWords.tsx`, `DrawnWords.tsx` reviewed (29 Dec); see below (S4, S6).
- Missing features before the old form can go: adding Stat callout, Achievements, Icon tray and Video hero; the
  case study closing image.
- h2 and h3 look the same on the site (Chris, 29 Dec: leave it). Also the case study summary and credits now take headings,
  lists and quotes (they were limited to bold, italic, link).

## Rooms (waiting)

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
  - Left, because a person would see it: the page thumbnails' and boxes' drags in the preview; hand arranging on a phone
    against on a computer.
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
- [ ] T10 Three case studies (`dumpstat`, `adelante-barbell-club`, `hug-a-mug`) have the new Credits filled and still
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
- [ ] T7 `audit.yml` stays switched off (28 Dec: Chris unsure, so nothing changes; it costs nothing while off). It
  would run every six hours and on every code push; its picture weights would be wrong with blank pictures. If an audit
  is wanted, make it run only on request first. It names a script that is gone.
