# Refactoring

Started 2026-12-28 with Chris. The one list for this project: what is left to unify, shrink or fix, and what is done.
Read it before refactoring, and update it in the same commit as the work.

## Goals (Chris)

1. Unify as much as possible: one version of each part, used everywhere.
2. Shrink the code.
3. Fix what the reviews turn up.

Chris is a designer: write findings in plain words. Stay organized, lose nothing, finish each item properly.

Order: the Pages fixes, then R4, R5, R6, then the rest of Pages. The rest of Rooms waits but stays on this list.

Ticked work is on `claude/beautiful-brown-qbt1c0` until Chris merges it: check there before redoing anything.

## How to work

- Review an area first, without editing. Add what you find here. Chris picks.
- One item, one commit, pushed before the next, with the tests that cover it. Goldens stay identical.
- Refactoring changes nothing a person sees. If a fix does, say so to Chris first.
- Bugs and new features are not refactoring. Label them.
- Say how each finding is known: **checked** (the code was read a second time), **tested** (a throwaway test showed
  it), **read** (one reading), **suspected**.
- Before removing code, search its callers and tests. `DEAD.md` records earlier removals.
- Shared parts: `docs/ui-rules.md` (and its "Still in two versions" table).

## Size

Lines in tracked `.ts .tsx .js .mjs .astro .css` files, leaving out `public/`, `docs/` and `.min.` files.
At 59a18bc, plus two of the Pages fixes: **105,875**. `src` 43,633, `scripts` (mostly tests) 40,490, `studio` 19,822,
`functions` 852. Note the new total when a batch is done.

    git ls-files | grep -E '\.(ts|tsx|js|mjs|astro|css)$' | grep -vE '^public/|\.min\.|docs/' | xargs cat | wc -l

## Pages

Reviewed 2026-12-28, not every file. All seven were handed to a fix run the same day; check `git log` and tick them.

- [x] P1 Text beside a picture: the form now takes the big heading and quote (5448673).
- [x] P2 Lists and headings beside a picture measured on a computer too (7042bb2).
- [x] P5 (15c545b) A post's video poster upload can wipe words typed meanwhile (`PostCanvas.tsx` `changePoster`).
- [x] P3 (6b215c5) Text block heading drawn bigger than on the site. Chris: shrink Pages to match the site.
- [x] P6 (cae4535) One shared piece for drawing typed words (pages, posts, case study top).
- [x] P4 (e7dc4c7) Show captions and row headings; an Edit button on a picked picture.
- [x] P7 (cf1a251) Remove the old single-paragraph typing left in `src/lib/builder/edit.ts`.

Not in that run:

- [ ] P8 On a light panel Pages draws headings black; the site draws them navy (read).
- [ ] P9 In phone view, headings inside body text use a 24px line, not the site's 19px (read).
- [ ] P10 On a post with a saved layout, a picture caption could run past its box (suspected).
- [ ] P11 Captions are gray to match the site; `docs/ui-rules.md` says never gray text. Chris to decide.
- [ ] Merge the picking, dragging, tapping and adding of `PageCanvas.tsx` and `PostCanvas.tsx` (large).
- [ ] A picture file dropped on a post seems not to work, as it does on pages (suspected; a missing feature).
- [ ] Review the files skipped: Page settings, the page list, Shuffle and dealing (`src/lib/builder/`), the small
  helpers.
- Missing features before the old form can go: adding Stat callout, Achievements, Icon tray and Video hero; the
  case study closing image.
- Chris to decide: h2 and h3 look the same on the site. Also the case study summary and credits now take headings,
  lists and quotes (they were limited to bold, italic, link).

## Rooms (waiting)

Reviewed 2026-12-28 in three parts. No way was found for a client to see another's room or an original sketch (the
watermark is applied in the browser, and the server trusts it). Nothing was tried on a real phone.

First:

- [ ] R1 Sketch upload stops when its panel leaves the screen: another tab, block or update (tested).
  `UploadPanel.tsx`, `SketchDrop.tsx`, `Composer.tsx`. Medium.
- [ ] R2 Mood board picks vanish on a slow connection (tested). `MoodBoardPicker.tsx`, `Composer.tsx`. Small.
- [ ] R3 Typed words lost: turning the phone while typing, "What they said" (tested); a failed draft save then a
  reload (read). `Composer.tsx`, `BlockWording.tsx`, `Drawer.tsx`. Small to medium.
- [x] R4 (27e6a8d) "Paid" carries over when the shared pay link changes (checked). `store.ts` `getPaid`, `setPaid`. Small.
- [x] R5 (ecf439f) An unreadable save request can clear a contract link and signed date (checked). `adminRoutes.ts` `body`.
  The same pattern in mark signed, mark paid, settings, mood board anchors, moving a note off a draft (read). Small.
- [x] R6 (2f0c5ed) A date typed without a year takes this year, so "Jan 5" typed in December is in the past (checked).
  `looseDate.ts`. Small.
- [ ] R7 Paste scope: week ranges misread; some price lines kept as deliverables (tested). `scopePaste.ts`. Small.
- [ ] R8 On a computer a long final-files list is cut off, and a long top note can disappear (tested on layout
  sizes, not in a browser). `deck/compose.ts`. Small to medium.

Later:

- [ ] R9 A phone and a computer can overwrite each other's draft (server side tested). `store.ts`. Medium.
- [ ] R10 Every change of a client's Yes/No sends an email, with no limit (tested). `clientRoutes.ts`.
- [ ] R11 The client's room and the preview are assembled by two near-copies (read). `clientRoutes.ts`. The
  differences about drafts, picks and contract links are on purpose.
- [ ] R12 Two or more versions of: choosing the look (no Browse in "Words and look"), dragging (four), block list,
  hand arranging, stage editor (one is dead) (read). Show Chris pictures before visible changes.
- [ ] R13 `Composer.tsx` does everything; split after R1 to R3 (read). Large.
- [ ] R14 Unused code: seven wordings in `ui/copy.ts`, old sketch handling in `upload.ts`, `deck/boxes.ts` (used
  only by its test); video, quote, files and "next" sized twice in `compose.ts` (read).
- [ ] R15 Removing a stage a client once opened fails (tested). `store.ts`.
- [ ] R16 After Close room, sent updates list Are.na mood board pictures that no longer load (tested). Chris to
  decide: show them or leave them out.

## Not reviewed

- [ ] Portfolio (`src/pages/portfolio.astro`, `src/scripts/portfolio/`, `src/lib/world.ts`).
- [ ] Site styles (`src/styles/parts/`).
- [ ] Tests and build scripts (`scripts/`): a large share of the code, and slow to run.
- [ ] Studio outside Pages and Rooms: Pieces, Site, `schemaTypes/`. The old form is to be removed, not tidied.
