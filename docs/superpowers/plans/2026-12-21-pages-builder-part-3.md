# Pages, part 3: video settings, pluses, Free, and the Layouts tool goes

Spec: `docs/superpowers/specs/2026-12-21-pages-builder-design.md`. Look: R4-01 and R4-02 (`docs/superpowers/specs/pages-builder/`).
Parts 1, 2 and 2b are built and on main. This part is the computer only; the phone is part 4, after its mockup.

## Why

Chris wants Pages to work like a site builder someone else could pick up ("dummy simple", like Cargo): every setting
he uses reachable from the page, nothing left over from the old tools.

## Rules for the build chat

- Chris's words only on screen: the list in the spec, plus Free, Redo, and the video words below, which are
  Chris's own field titles shortened.
  Never lattice, Rail, unit, candidate or pin.
- Look rules from CLAUDE.md: Inter Tight and Gothic A1, navy/ink/white/light gray plus one red, square corners,
  no transparency, no gray text.
- The dealer does not change: `deal.ts`, `dealForPost.ts`, `lattices.ts`, `rng.ts`. Goldens are never re-recorded.
- Do not merge, deploy or open a pull request.

## Tasks

### 1. Pluses instead of words in the margins

- The Add to the row strips (`PageCanvas.tsx`) show a plus, not the words. Same place, same size, same rule for when
  they show. `aria-label` keeps "Add to the row".
- Place here (on a case study between rows and at the end; on a post, `data-add-zone` in `PostCanvas.tsx`) shows a plus
  in the dashed box, not the words. A click still opens the same chooser.
- The plus is drawn, not typed: two navy bars, 2px, square ends, 16px across.

### 2. The bar over the words

- While typing in a box (a post or a case study), the Edit/Remove bar sits above the box, not over its first line.
  If there is no room above (the top of the page), it sits below the box.

### 3. Video settings in the bar

- Picking a video (a `mediaVideo` in a row, on a case study or a post) shows its settings in the bar, one click each,
  no menu inside a menu. The words are the field titles Chris already uses in Structure (`videoFields.ts`), shortened:
  Playback: Click to play, Poster with play button, Autoplay (`videoPlayback`: click, poster, autoplay);
  Mute audio (`videoMuted`, on or off); Poster background: None, Black, White (`videoPosterBackground`);
  Change poster (`videoPoster`, the same picker Change image uses).
- The address of the video (`url`, `videoSrc`, file) stays in Structure; Edit opens it there at that item.
- Each change is one patch to that item only.

### 4. Free

- A Free button in the bar beside Grid, off by default. With it on, dragging or resizing a box on a post, or a loose
  piece on a case study, ignores the column lines (`edit.ts` already takes `free`, as the Layout view used it).
  It is not saved; it lasts while the page is open.

### 5. The Layouts tool goes

- First check, and put the answers in the report:
  - Does any document hold a grid made in the Layouts tool (a `layoutSpec` whose `latticeId` is not mobile, six, rail,
    room or post, or a lattice document)? Query the dataset with the Studio's client in a script, read-only.
  - Does anything outside `LayoutsTool.tsx` import from it or from `layoutsModel.ts`?
- If no document uses a grid of Chris's own: remove `layoutsTool` from `sanity.config.ts` and the tool's files.
  Keep anything Pages or the site still imports (`layoutLattice` in `layoutsModel.ts` is used by `PostCanvas.tsx`).
  If one does, stop and report which; do not remove the tool.
- `grep -r layoutsTool studio src` finds nothing after.

## Done (send all of it)

1. Goldens and every `scripts/test-*.mjs` touched pass; new checks in `test-pages-tool.mjs` for the pluses (no words,
   still labelled), the bar not covering a typed line, each video setting writing one patch, Free moving a box off the
   column lines, and Free off snapping again.
2. `git diff main --stat` shows no change to `deal.ts`, `dealForPost.ts`, `lattices.ts`, `rng.ts`.
3. `npx sanity build` in `studio/` succeeds.
4. Screenshots at 1440x900, not Zoom out: a case study with the pluses, a picked video with its settings in the bar,
   a post while typing.
5. The two answers from task 5, and a list of anything not done.
