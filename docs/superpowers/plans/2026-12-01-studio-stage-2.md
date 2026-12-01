# Studio Stage 2 (Media Row Editor) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the media row the one block Chris needs. It's edited as a live miniature of itself, its items can be image, video or text (text with notes under it), and blocks are added from a thumbnail menu. The trial Studio comes first; live follows Chris's go-ahead.

**Architecture:** Studio work is a custom object input for `mediaRowSection`. It shows a miniature of the row drawn from the document value, one-tap controls that patch `rowLayout`, `cellShape` and `panel`, and drag/Move reordering that patches `items`. Item editing stays in Sanity's own item form, opened through the form's path-open callback, so no field editor is rebuilt. A new member type `mediaTextItem` joins `items`. The site renders it inside the existing row system in `src/components/Sections.astro`. The rules about what a row looks like (aspect of a text item, how many slots) live in one pure module, `src/lib/rowText.ts`. Both the site and the miniature use it, so the two can't disagree.

**Tech Stack:** Sanity Studio 6.25 (React 19, Sanity UI 4 with menu components from `@sanity/ui/menu`), Astro 7, `@portabletext/to-html` via `src/lib/portableText.ts`, esbuild-loaded Node tests.

**Spec:** `docs/superpowers/specs/2026-12-01-studio-overhaul-design.md` (stage 2, "Phone and desktop feel", the thumbnail add-menu note, Refinements). Mockups: `2026-12-01-studio-overhaul-mockups.html`, section 3.

## Global Constraints

- All stage 1 constraints carry over: no field renamed or removed; tsc stays at ≤25 errors; `sanity build` and every `scripts/test-*.mjs` touched stay green; verify-studio-deploy strings stay; house look (square, opaque 1px selection, heavy edge only on Publish, ≥40px targets on `pointer: coarse`).
- `mediaImage` and `mediaVideo` fields are untouched. `mediaTextItem` is purely additive.
- The site must render `mediaTextItem` **before** Chris can create one in the live Studio. Site and schema ship in the same merge to `main`.
- The trial Studio (`rumeau-design-co-trial.sanity.studio`, deployed from `claude/**`) shares the production dataset. Nothing in this plan writes content except Chris's own edits.
- Text item copy is plain and short: "Text", "Notes under the text".

## Review Focus

1. **A row holding only text items** (or text plus a self-hosted clip, whose aspect is unknown) must still get a sane size, not a collapsed or zero-width row. Pinned in Task 2.
2. **A text item whose words outgrow its slot**: the row grows taller, and nothing is clipped. Pinned in Task 3 by a browser test.
3. **Reordering with a stale value.** A drag or Move must write the order from the current `items` by `_key`, never by index from an old render. Pinned in Task 4.
4. **Existing rows** (images and videos only) render exactly as before. Pinned in Task 3: a fixture row's HTML is unchanged except for the new code path.
5. **The miniature with missing media** (an image not yet uploaded, a video with no poster) shows a labelled placeholder or the video's first frame, never a broken image. Pinned in Task 4.

---

### Task 1: CI runs the new tests; trial Studio confirmed

**Files:**
- Modify: `.github/workflows/build-check.yml` (add steps)

**Interfaces:**
- Produces: nothing used by code. Every later task's tests run in CI.

- [ ] **Step 1:** Add steps running `node scripts/test-workflows.mjs` and `node scripts/test-studio-lib.mjs` next to the existing `node scripts/test-schema-shape.mjs` step, after its `npm install`.
- [ ] **Step 2:** Push. Confirm with `gh api repos/tegix62/rdc/actions/workflows/build-check.yml/runs?per_page=1&branch=claude/hopeful-mccarthy-druge8` that the run concluded `success`, and that the latest deploy-studio run on this branch deployed to the trial host (job log mentions `rumeau-design-co-trial`).
- [ ] **Step 3:** If the trial deploy failed for a reason only the Sanity project owner can fix (hostname creation or CORS), stop and report the exact error to Chris. That's a settings change in sanity.io/manage, not code.
- [ ] **Step 4: Commit.** `ci: run workflow and studio-lib tests in build-check`

---

### Task 2: Row rules for text items (pure module)

**Files:**
- Create: `src/lib/rowText.ts`
- Create: `scripts/test-row-text.mjs` (esbuild-bundles the module, like `scripts/test-caption.mjs`)

**Interfaces:**
- Produces in `src/lib/rowText.ts`:
  - `TEXT_ITEM = 'mediaTextItem'`
  - `hasText(item): boolean`: true when `item._type === TEXT_ITEM` and its `body` holds at least one block with non-empty text, or `notes` holds at least one image with an asset.
  - `textItemAspect(otherAspects: number[]): number`: the mean of the known aspects of the row's other items, or `1` when there are none.
  - `NOTES_MAX = 4`
- Consumed by Task 3 (site) and Task 4 (miniature, imported through a relative path from `studio/`, so it must import nothing from Astro or the DOM).

- [ ] **Step 1: Write the failing test** `scripts/test-row-text.mjs`, with the same check/exit style as the other tests:
  - `hasText` is false for `{_type: 'mediaTextItem'}`, for `body: []`, and for a body whose spans are all `''`.
  - `hasText` is true for one span `'Hi'`, and true for empty words plus one note with `asset._ref`.
  - `hasText` is false for any other `_type`.
  - `textItemAspect([0.8, 1.5]) === 1.15`, `textItemAspect([]) === 1`, and `textItemAspect([NaN, 2]) === 2` (unknown aspects ignored).
  - `NOTES_MAX === 4`.
- [ ] **Step 2: Run** `node scripts/test-row-text.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the module.
- [ ] **Step 4: Run** it. Expected: PASS. Add it to build-check (the Task 1 pattern).
- [ ] **Step 5: Commit.** `site: row rules for text items`

---

### Task 3: The text item: schema and site rendering

**Files:**
- Modify: `studio/schemaTypes/caseStudySections.ts` (new `mediaTextItem` type, added to `mediaRowSection.items.of` and to `caseStudySectionTypes`)
- Modify: `studio/schemaTypes/index.ts`, only if member types are registered there
- Modify: `src/components/Sections.astro` (the `mediaRowSection` case and `mediaAspect`)
- Modify: `src/styles/parts/08-media.css` (`.media-row__text`, `.media-row__notes`)
- Modify: `scripts/test-schema-shape.mjs`
- Create: `scripts/test-media-row-text.mjs` (browser test on a built preview page, following `scripts/test-media-row-slots.mjs`)

**Interfaces:**
- Consumes: `hasText`, `textItemAspect`, `TEXT_ITEM`, `NOTES_MAX` (Task 2).
- Produces: schema type `mediaTextItem`, with fields:
  - `body`: array of `block`. Styles `normal`, `h3` ("Heading"), `h4` ("Small heading"). Decorators strong and em. Lists bullet and number. Annotation `link`, with the same shape as `captionField`'s link.
  - `notes`: array of `imageSpec()`, `validation: max(NOTES_MAX)`, title `Notes under the text`, description "Small pictures that sit in the space below the words."
  - Preview: the first text, or "Text", plus "· N notes".

- [ ] **Step 1: Write the failing schema assertions:**
  - `mediaRowSection.items.of` types are `['mediaImage', 'mediaVideo', 'mediaTextItem']`.
  - `mediaTextItem.body` offers `link`, `strong` and `em`, with styles exactly normal, h3 and h4.
  - `mediaTextItem.notes` is an array of image with alt (the existing alt check covers it once the type exists).
- [ ] **Step 2: Write the failing browser test** `test-media-row-text.mjs` against a fixture page. Follow how `test-media-row-slots.mjs` renders its rows. If it renders from fixtures through `Sections.astro`, add a fixture row of `[image 4:5, mediaTextItem with 2 paragraphs + 2 notes]` in equal-slot `fit` mode, plus a second row whose text is 40 paragraphs long. Assert:
  - The text cell's width equals the image cell's width (±1px).
  - The notes render as two `img` elements inside `.media-row__notes`, after the text.
  - In the long row, the text cell's `scrollHeight <= clientHeight` (no clipping), and the row's height is greater than the short row's.
  - In a `shape`-mode row of `[image 0.8, image 1.5, text]`, the text cell's flex-grow equals `1.15`.
  - A fixture row of images only produces byte-identical HTML for that row before and after this task. Snapshot it in Step 2, before changing `Sections.astro`.
- [ ] **Step 3: Run both.** Expected: FAIL.
- [ ] **Step 4: Implement the schema type** and register it.
- [ ] **Step 5: Implement the site side.**
  - The `mediaRowSection` filter keeps items where `hasText(i)`.
  - `mediaAspect(item)` for a text item returns `textItemAspect` of the row's other items' known aspects. Pass the row in, or compute it once per row before mapping.
  - Render the text item as `<figure class="media-row__item media-row__item--text"><div class="media-row__text" set:html={renderPortableText(item.body)} /><div class="media-row__notes">…Img per note…</div></figure>`.
  - CSS: the text cell is `aspect-ratio: var(--cell-ar)` in slot rows, with `min-height` left at `auto` so long words grow the cell. Text top-aligned, notes at the bottom (`margin-top: auto` in a column flex). Notes sit in one row with a gap, equal widths, each `max-height` about a quarter of the cell, uncropped. The site's body type and spacing come from existing tokens, with no new values. On phones, rows stack as they do today.
- [ ] **Step 6: Run** the schema test, the new browser test, `node scripts/test-media-row-slots.mjs` and the site `npm run build`. Expected: all pass.
- [ ] **Step 7: Commit.** `rows: a text item with notes, on the site and in Studio`

---

### Task 4: The row editor (Studio)

**Files:**
- Create: `studio/components/rowEditor/MediaRowInput.tsx` (the object input)
- Create: `studio/components/rowEditor/RowMiniature.tsx` (miniature, drag, selection)
- Create: `studio/components/rowEditor/RowControls.tsx` (layout, slot and panel chips)
- Create: `studio/lib/rowOrder.ts` (pure reorder helpers)
- Modify: `studio/schemaTypes/caseStudySections.ts` (`mediaRowSection.components.input`; hide `rowLayout`, `cellShape` and `panel` from the default render, because the controls replace them; nothing removed)
- Modify: `scripts/test-studio-lib.mjs`

**Interfaces:**
- Consumes: `textItemAspect`, `TEXT_ITEM` (Task 2), through a relative import of `../../../src/lib/rowText`.
- Produces in `studio/lib/rowOrder.ts`:
  - `moveByKey<T extends {_key: string}>(items: T[], key: string, to: number): T[]`, which clamps `to` and returns a new array.
  - `moveStep<T extends {_key: string}>(items: T[], key: string, delta: -1 | 1): T[]`.
- Produces: `MediaRowInput(props: ObjectInputProps)`.

- [ ] **Step 1: Write the failing tests** in `test-studio-lib.mjs` for `rowOrder`:
  - `moveByKey` moves by key, not by index.
  - It clamps out-of-range targets.
  - An unknown key returns an equal copy.
  - `moveStep` at either end is a no-op copy.
  - Inputs aren't mutated.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement `rowOrder.ts`.** Run. Expected: PASS.
- [ ] **Step 4: Implement the editor.**
  - **Miniature:**
    - One cell per item, sized by the same rules as the site: equal slots give `flex: 1 1 0` and the slot aspect, shape mode gives each item its aspect. Text uses `textItemAspect`.
    - Images use `@sanity/image-url` at 400px.
    - Videos use their poster. With no poster, a muted `<video preload="metadata">` of the file or src at `#t=0.1` serves as the first frame. YouTube or Vimeo with no poster falls back to the provider thumbnail URL. Anything else gets a labelled placeholder.
    - A text cell shows its first heading or line and small note thumbnails.
    - The panel tint matches `panel`.
  - **Selecting and reordering:**
    - Clicking or tapping a cell selects it with the 1px edge and opens the item in Sanity's own item form, via `useFormCallbacks().onPathOpen([...props.path, 'items', {_key}])`. Sanity's dialog is full-screen on a phone, which is this plan's stand-in for the spec's bottom sheet; see Rulings in the handoff.
    - A numbered handle per cell drags with pointer events. Drag starts only from the handle, or after a 400ms long-press on touch.
    - The selected item also gets ← → Move buttons (`moveStep`).
    - Keyboard: arrows move selection, Alt+arrow moves the item, Enter opens it.
    - Every reorder writes `set(newItems, ['items'])`, with `newItems` computed by key from the current `props.value`.
  - **Controls:**
    - Layout is By shape / Equal · whole / Equal · cropped.
    - Slot is Auto, 2:1, 3:2, 5:4, 1:1, 4:5, 2:3, 9:16, with small shape icons, disabled unless equal. Values come from the existing `cellShape` options list, imported rather than retyped.
    - Panel is None / Light / Dark.
    - Each is a `set()` patch. Square chips, opaque 1px selection plus a heavier label weight. On `pointer: coarse` the slot chips scroll sideways in one line.
  - **Add:** + Image, + Video and + Text buttons append a new member with a fresh `_key` and open it.
  - **Below the controls:** `props.renderDefault(props)` renders the heading and label fields, and the default `items` list in `options.layout: 'grid'`. That keeps Sanity's own add, remove and duplicate actions as a fallback.
  - **Desktop wide panes:** the item form opens in Sanity's dialog as usual. A true side-by-side inspector is deferred.
- [ ] **Step 5: Verify.** `node scripts/test-studio-lib.mjs`, `node scripts/test-schema-shape.mjs`, `cd studio && npx sanity build --yes`, tsc ≤25.
- [ ] **Step 6: Commit and push.** This deploys the trial Studio. `studio: the media row edited as a row`

---

### Task 5: Thumbnail add-block menu and `/split`

**Files:**
- Create: `studio/static/blocks/*.svg`, one per addable and rarely-used block: `mediaRowSection`, `textSection`, `gridSection`, and the four rare blocks.
- Modify: `studio/schemaTypes/caseStudy.ts`, `studio/schemaTypes/page.ts` (`sections.options.insertMenu.views`)
- Modify: `studio/components/BlockMenu.tsx` (the Rarely used menu shows the same pictures)
- Modify: `studio/components/slashCommands.ts` (`split`)
- Modify: `scripts/test-schema-shape.mjs`

**Interfaces:**
- Consumes: `ADDABLE_BLOCKS`, `RARELY_USED_BLOCKS` (stage 1 `lib/blockMenu.ts`).
- Produces: `blockPreviewUrl(name: string): string | undefined` in `studio/lib/blockMenu.ts`, returning `/static/blocks/${name}.svg` for listed blocks and `undefined` otherwise.

- [ ] **Step 1: Write the failing tests.**
  - `test-studio-lib.mjs`: `blockPreviewUrl` returns the path for every addable and rare block, and `undefined` for retired ones.
  - `test-schema-shape.mjs`: both sections fields have `options.insertMenu.views` with names `['grid', 'list']`, and every addable and rare block has a file at `studio/static/blocks/<name>.svg`.
  - In the slash-command test (or `test-schema-shape.mjs` if none covers it): `SLASH_COMMANDS.split === 'mediaRowSection'`, and the split command's inserted block carries two items, `mediaImage` then `mediaTextItem`, each with a `_key`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **SVGs:** 160×100 line drawings of each layout, 1px strokes, square corners, `currentColor`, legible in light and dark.
  - **insertMenu:** `views: [{name: 'grid', previewImageUrl: blockPreviewUrl}, {name: 'list'}]`.
  - **`/split`:** inserts `{_type: 'mediaRowSection', rowLayout: 'fit', items: [{_type: 'mediaImage', _key}, {_type: 'mediaTextItem', _key}]}`. Keep `defineBehavior` inside the factory.
- [ ] **Step 4: Verify** the tests, the build and tsc.
- [ ] **Step 5: Commit and push.** `studio: add-block menu as thumbnails; /split makes an image-and-text row`

---

### Task 6: Docs, review, Chris on the trial, then live

- [ ] **Step 1:** `EDITING.md`: a short "Media rows" section covering add, tap to edit, drag by the number or use the arrows, layout and slot chips, text with notes. `DEAD.md`: nothing is removed in stage 2. Say so in the stage notes only if something was.
- [ ] **Step 2:** Run every test touched, the Studio build, tsc and the site build. Push.
- [ ] **Step 3:** Run the final whole-branch review (executing-plans' final review). Fix Critical and Important with tests first.
- [ ] **Step 4:** Hand Chris the trial Studio link and this check list, on phone and desktop:
  1. Make a row with image + text + notes.
  2. Reorder by dragging and with the arrows.
  3. Switch layout and slot and watch the miniature.
  4. A video with no poster shows a frame.
  5. Add blocks from the thumbnail menu.
  6. Use `/split` in a blog post.
  7. Find the preview page for that row.
- [ ] **Step 5:** On Chris's go-ahead, open the PR to `main` (this session can't push to `main`). He merges, and the live Studio and site deploy together.
