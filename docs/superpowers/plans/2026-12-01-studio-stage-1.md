# Studio Stage 1 (Clean-up and Look) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reshape Sanity Studio around Chris's two main jobs, editing a project page and adding a piece, by removing unused tools, regrouping forms and the side list, and applying his look, with no content changes.

**Architecture:** All changes live in `studio/` config, structure and schema presentation (groups, fieldsets, titles, initial values). No field is renamed or removed, and no document is written. Pure decisions (which tools show, which blocks can be added) live in small React-free modules under `studio/lib/` so Node tests can load them through the existing esbuild stub loader. The rest is verified by `sanity build`, the schema-shape test and Chris's eyes.

**Tech Stack:** Sanity Studio 6.25 (React 19, Sanity UI 4, styled-components 6), TypeScript, Node test scripts in `scripts/`, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-01-studio-overhaul-design.md` (mockups beside it: `2026-12-01-studio-overhaul-mockups.html`)

## Global Constraints

- No schema field is renamed or removed, and no document is written. Field `name`s are load-bearing for the site's GROQ.
- Keep these strings in the built schema, because `scripts/verify-studio-deploy.mjs` checks for them: `Slot shape`, `Page Builder`, `mediaRowSection`, `Portrait-ish landscape (5:4)`, `Label for the Page Builder list`, `Panel behind the row`, `Phone video (9:16)`.
- Sanity UI 4: `gap`, not `space`, on Stack/Inline. Span-rendered Buttons use `aria-disabled`.
- `cd studio && npx tsc --noEmit -p .` must report no more than the 25 known errors.
- Every task ends green on `node scripts/test-schema-shape.mjs` and `cd studio && npx sanity build --yes`.
- `defineBehavior` in `components/slashCommands.ts` stays inside its factory. Blog slash commands keep working.
- Look: square corners, 1px boxes, selection is one opaque 1px edge. A heavier bottom edge appears only on the Publish button. No translucent borders. Compact on a mouse; on `(pointer: coarse)`, tap targets reach at least 40px.
- Copy: plain, short field titles (two or three words). Explanations go in `description`.
- Nothing under `studio/` is pushed until Task 1 has landed. Today a push to any `claude/**` branch redeploys the live Studio.
- Stage 1 goes live by merging to `main` (Chris: "straight to live").

## Review Focus

1. **A piece (Grid Item) must never open on an empty form.** Sanity picks a static `default` group even when it's hidden, so caseStudy uses no `default` and orders its groups so the first visible one is right. Pinned in Task 4.
2. **Old documents with no `pageType`** must behave as a project, as the site treats them. Pinned in Task 4: predicates called with `{}`.
3. **Retired block types must still render and stay editable or deletable** in existing projects, pages and posts, even though they can't be added. Pinned in Task 5: every retired type remains in `of`.
4. **Legacy fields that still hold content must stay visible**, so nothing becomes uneditable before stage 4 moves it. Pinned in Task 4.
5. **Site settings must open when only a draft exists, or none.** Pinned in Task 3's step: query includes drafts and falls back to the type list.

---

### Task 1: Studio deploys only from `main`; faster site builds

**Files:**
- Modify: `.github/workflows/deploy-studio.yml` (the `push.branches` list)
- Modify: `.github/workflows/deploy-production.yml`, `.github/workflows/deploy-pages.yml` (setup-node and install steps)
- Create: `scripts/test-workflows.mjs`

**Interfaces:**
- Produces: nothing used by other tasks; unblocks pushing `studio/` changes from this branch.

- [ ] **Step 1: Write the failing test** `scripts/test-workflows.mjs`, reading the YAML as text (no YAML dependency in the repo), with the same `check(name, ok, detail)` / exit-code style as `test-schema-shape.mjs`:
  - `deploy-studio push branches are exactly [main]`: the `branches:` line under `push:` equals `[main]`.
  - `deploy-production caches npm`: the setup-node `with:` block contains `cache: npm`, and the install step is `npm ci`.
  - `deploy-pages caches npm`: same two assertions.
- [ ] **Step 2: Run it.** `node scripts/test-workflows.mjs`. Expected: three FAIL lines, exit 1.
- [ ] **Step 3: Edit the workflows.** In `deploy-studio.yml`, `branches: [main]`, with a comment saying branch pushes used to redeploy the live Studio. In both deploy workflows, add `cache: npm` under setup-node, and replace the first `npm install` with `npm ci`. Leave the later `npm install --no-save aws4fetch@1.0.20` as it is.
- [ ] **Step 4: Run it.** `node scripts/test-workflows.mjs`. Expected: three `ok`, exit 0. Confirm the root `package-lock.json` is in sync: `npm ci --dry-run` exits 0.
- [ ] **Step 5: Commit and push** (`git push -u origin claude/hopeful-mccarthy-druge8`). Message: `ci: deploy Studio only from main; cache npm in site deploys`.

---

### Task 2: Top bar: four tools, alt-text count

**Files:**
- Create: `studio/lib/navTools.ts`
- Create: `studio/components/NavToolMenu.tsx`
- Modify: `studio/sanity.config.ts` (plugins, tools, `studio.components.toolMenu`, presentation `title`)
- Modify: `studio/tools/AltTextTool.tsx` (export the "needs alt text" query and predicate)
- Modify: `studio/tools/BulkSketchTool.tsx:254-258` (title)
- Modify: `studio/package.json` (remove `@sanity/vision`)
- Modify: `scripts/lib/load-schema.mjs` (add `loadStudioModule`)
- Create: `scripts/test-studio-lib.mjs`

**Interfaces:**
- Produces: `loadStudioModule(root: string, relPath: string): Promise<Record<string, any>>` in `scripts/lib/load-schema.mjs`, which bundles any `studio/` file with the same stubs as `loadSchemaTypes` and returns its exports. Tasks 5 and 6 use it.
- Produces: `arrangeTools<T extends {name: string; title: string}>(tools: T[], missingAlt: number | null): T[]` and `TOOL_ORDER = ['structure', 'presentation', 'alt-text', 'bulk-sketches']` in `studio/lib/navTools.ts`.
- Produces: `MISSING_ALT_QUERY: string` and `needsAlt(asset): boolean` exported from `AltTextTool.tsx`, the tool's own definition of a backlog item. The count must equal the tool's list length.

- [ ] **Step 1: Write the failing test** `scripts/test-studio-lib.mjs` (the file Tasks 5 and 6 extend), loading `studio/lib/navTools.ts` with `loadStudioModule`:
  - `arrangeTools` drops `vision` and `fonts` if present.
  - Output order follows `TOOL_ORDER`; unknown tools go after, in input order.
  - Titles become: `presentation` → `Click to edit`, `bulk-sketches` → `Sketches`, `alt-text` → `Alt text`.
  - With `missingAlt = 145`, the alt-text title is `Alt text · 145`. With `0` or `null`, it's `Alt text`.
  - The input array and its objects aren't mutated.
- [ ] **Step 2: Run it.** `node scripts/test-studio-lib.mjs`. Expected: FAIL (module not found / `loadStudioModule` not exported).
- [ ] **Step 3: Implement** `loadStudioModule` (share the stub plugin with `loadSchemaTypes`, bundle to a temp `.mjs`, import it), and `arrangeTools`.
- [ ] **Step 4: Run it.** `node scripts/test-studio-lib.mjs`. Expected: PASS. `node scripts/test-schema-shape.mjs` still passes.
- [ ] **Step 5: Wire it into Studio.**
  - Remove `visionTool()` and its import, and `fontsTool` from `tools` (Task 3 places its component in Structure). Run `npm uninstall @sanity/vision` in `studio/`.
  - `presentationTool({title: 'Click to edit', ...})`.
  - BulkSketch tool title `Sketches`.
  - `NavToolMenu(props: ToolMenuProps)` fetches the count once on mount and again on window `focus`, with `useClient({apiVersion: '2024-01-01'})`, `MISSING_ALT_QUERY` and `needsAlt`. It returns `props.renderDefault({...props, tools: arrangeTools(props.tools, count)})`.
  - Register `studio: {components: {toolMenu: NavToolMenu}}`.
- [ ] **Step 6: Verify.** `cd studio && npx sanity build --yes` passes. `npx tsc --noEmit -p .` shows ≤25 errors. `grep -r "@sanity/vision" studio --include=*.ts* --exclude-dir=node_modules` finds nothing.
- [ ] **Step 7: Commit.** `studio: top bar is Content, Click to edit, Alt text (count), Sketches`

---

### Task 3: Side list, Site settings, and the Preview view removed

**Files:**
- Modify: `studio/structure.ts`
- Modify: `studio/components/PagePreview.tsx` (keep `PREVIEW_URL` and `pathFor`, delete the `PagePreview` view component)
- Modify: `studio/components/BlogPostPreviewBar.tsx` (one "Open preview" button)
- Modify: `studio/tools/FontsTool.tsx` (export the component as `FontsPane`)
- Modify: `studio/documentActions.ts` (drop `pageTypeBadge`), `studio/sanity.config.ts` (badges)

**Interfaces:**
- Consumes: `pathFor`, `PREVIEW_URL` from `PagePreview.tsx` (unchanged signatures).
- Produces: `FontsPane: ComponentType` exported from `tools/FontsTool.tsx`.

No automated test: Structure output can only be seen in a running Studio. It's verified by build and by Chris.

- [ ] **Step 1: Rewrite the structure** as:
  - `S.divider().title('Work')`
  - Projects: the orderable list, unchanged id `projects-ordered`.
  - Pieces: the current Grid Items list, retitled, same filter, template `caseStudy-grid-item`.
  - Sketches: unchanged.
  - `S.divider().title('Writing')`
  - Pages: `S.documentTypeListItem('page')`.
  - Blog: `S.documentTypeListItem('blogPost').title('Blog')`.
  - `S.divider()`
  - Site settings: a list containing Settings, Contact form and Fonts (no Tags: nothing uses them, so the `tag` type is filtered out of every list but stays in the schema) (`S.component(FontsPane).title('Fonts')`).
  - For Settings and Contact form, the child resolves the document id at open time with `context.getClient({apiVersion: '2024-01-01'}).fetch('*[_type == $t][0]._id', {t})`, strips a `drafts.` prefix, and returns `S.document().schemaType(t).documentId(id)`. If there's no id, it returns `S.documentTypeList(t)`.
  - Remove the trailing `S.documentTypeListItems()` spread.
- [ ] **Step 2: Remove the Preview view.** `defaultDocumentNode` returns `S.document()` for every type. Delete the `PagePreview` component and its imports. `BlogPostPreviewBar` keeps one button, "Open preview ↗", opening `PREVIEW_URL + pathFor(doc).path` in a new tab, disabled (via `aria-disabled` if span-rendered) with the note "Add an address first" when there's no path.
- [ ] **Step 3: Badges.** Drop `pageTypeBadge` from config and file. Keep `passwordBadge` and `openLiveAction`.
- [ ] **Step 4: Verify.** Build passes, tsc ≤25, schema test passes. `grep -rn "page-preview\|PagePreview\b" studio --include=*.ts* --exclude-dir=node_modules` returns only the `PagePreview.tsx` filename and its `pathFor`/`PREVIEW_URL` imports.
- [ ] **Step 5: Commit.** `studio: side list grouped Work / Writing / Site settings; Preview view removed`

---

### Task 4: Project and piece forms

**Files:**
- Modify: `studio/schemaTypes/caseStudy.ts` (groups, field `group`/`fieldset` assignments, field order, titles, a new `intro` fieldset, `tileOptions` retitled)
- Modify: `scripts/test-schema-shape.mjs`

**Interfaces:**
- Produces: caseStudy groups `page`, `piece`, `details`, `all-fields`. Task 7's docs describe them.

Group behaviour this relies on, read from Sanity 6.25 source: with no group marked `default`, Sanity opens the first group that isn't hidden. A schema may declare its own `all-fields` group (it's kept even with no fields), which then replaces the automatic one and keeps "show everything" behaviour.

- [ ] **Step 1: Write the failing assertions** in `test-schema-shape.mjs`, under a new `// --- stage 1 form layout` heading:
  - caseStudy group names, in order, are `['page', 'piece', 'details', 'all-fields']`, titled `Page`, `Piece`, `Tile & details`, `All fields`, and no group has `default`.
  - Group `hidden` predicates, called with `{document}`:
    - `page` and `details` are hidden on `{pageType: 'Grid Item'}` and shown on `{pageType: 'Case Study'}` and `{}`.
    - `piece` is the inverse.
    - `all-fields` is never hidden.
  - Fields in the `piece` group, in schema order, start `title, slug, mainImage, category, parentBrand, assetType`.
  - Fields in the `page` group are exactly `title`, the `intro` fieldset members (`headline, subtitle, summary, client, clientLogo, resultStat`), `sections`, `closingImage`, in that order. `sections` keeps a title containing `Page Builder`.
  - `LEGACY = ['body', 'servicesRendered', 'merchGrid', 'flyerGrid', 'processGrid', 'filmEmbed']`: each `hidden` returns `true` for `{document: {pageType: 'Case Study'}, value: undefined}` and for `value: []`, and `false` for `value: [{_key: 'a'}]`. `filmEmbed` uses `value: 'x'`, since it's a string. All of them are in group `details`.
  - Groups `tile`, `credits`, `seo` and `legacy` no longer exist.
  - Update the existing "those predicates hide on Grid Item and show on Case Study" check to pass `value` for the `LEGACY` names, so it still proves the Grid Item / Case Study split for them.
- [ ] **Step 2: Run it.** `node scripts/test-schema-shape.mjs`. Expected: the new checks FAIL. Existing checks pass.
- [ ] **Step 3: Rework the groups and field order in `caseStudy.ts`.**
  - Groups (no `default`):
    - `page`: hidden when `document?.pageType === 'Grid Item'`.
    - `piece`: hidden unless it is.
    - `details`: same predicate as `page`.
    - `all-fields`: never hidden.
  - Field groups:
    - `title`: `['page', 'piece']`.
    - `slug`, `mainImage`, `category`, `assetType`, the `tileOptions` members and the `hero` video fieldset members: `['piece', 'details']`.
    - `parentBrand`: `['piece']`.
    - Intro fields, `sections` and `closingImage`: `['page']`.
    - `heroUploads`, credits, the search fields, `access` and legacy: `['details']`.
  - Field order: `title, slug, mainImage, category, parentBrand, assetType`, then the `tileOptions` fields (now also `thumbnail, fullScan, medium, year, realWidth`, moved into that fieldset), then the `hero` fieldset fields, then the intro fields, `sections`, `closingImage`, then the details-only fields.
  - `tileOptions` is titled `More`, collapsed, with the description rewritten to name what's inside it. The new `intro` fieldset is titled `Intro`, collapsed, and holds headline, subtitle, summary, client, clientLogo and resultStat.
  - Each legacy field's `hidden` becomes "Grid Item, or empty value", so legacy fields show only when they hold something.
  - Keep every existing `hidden` predicate the tests already pin.
- [ ] **Step 4: Shorten the titles** with no meaning change. Move today's explanation text into `description`.
  - `Grid Thumbnail - the tile image` → `Tile picture (optional)`
  - `Main Project Image - page hero, and tile fallback` → `Main image`
  - `Category - drives the Portfolio filters` → `Category`
  - `Parent Brand - the project this belongs to` → `Belongs to`
  - `Asset Type - what kind of artefact` → `What it is`
  - Medium, Year and Real width lose their "(optional)" and "for its label" text from the title.
  - `Page Builder - the body of the project page` → `Page Builder`
  - Show `category` and `assetType` as horizontal radios (`options.layout: 'radio', direction: 'horizontal'`).
- [ ] **Step 5: Run it.** `node scripts/test-schema-shape.mjs` shows all ok. Build passes, tsc ≤25. The printed form-size line still appears; record the new numbers in the commit message.
- [ ] **Step 6: Commit.** `studio: projects open on Page, pieces on a six-field form`

---

### Task 5: Block menus: main blocks, a "Rarely used" button, retired blocks hidden

**Files:**
- Create: `studio/lib/blockMenu.ts`
- Create: `studio/components/BlockMenu.tsx`
- Modify: `studio/schemaTypes/caseStudy.ts` (`sections` field: `components.input`)
- Modify: `studio/schemaTypes/page.ts` (its sections array: same)
- Modify: `studio/schemaTypes/blogPost.ts` (`body.options.insertMenu.groups`, ordering only)
- Modify: `scripts/test-studio-lib.mjs`, `scripts/test-schema-shape.mjs`

**Interfaces:**
- Consumes: `loadStudioModule` (Task 2).
- Produces, in `studio/lib/blockMenu.ts`:
  - `ADDABLE_BLOCKS = ['mediaRowSection', 'textSection', 'gridSection']`. `textSection` stays addable until stage 2's text item exists, because Chris must still be able to add copy.
  - `RARELY_USED_BLOCKS = ['achievementsSection', 'videoHeroSection', 'statCalloutSection', 'aestheticRangeSection']`
  - `RETIRED_BLOCKS = ['fullImageSection', 'mediaTextSection', 'videoSection', 'twoUpSection', 'threeUpSection', 'imageTextSection']`
  - `splitBlockTypes<T extends {name: string}>(of: T[]): {addable: T[]; rare: T[]}`, which keeps input order and drops anything retired or unlisted.
- Produces: `BlockMenuInput(props: ArrayOfObjectsInputProps)`, used by both sections fields.

- [ ] **Step 1: Write the failing tests.**
  - In `test-studio-lib.mjs`: `splitBlockTypes` puts each name in the right bucket, keeps order, and the three lists don't overlap.
  - In `test-schema-shape.mjs`:
    - For `caseStudy.sections` and `page.sections`, every member type is in exactly one of the three lists. A new block type must be classified on purpose.
    - Every `RETIRED_BLOCKS` type that was in each `of` before this task is still there, so existing content renders.
    - Both fields have `components.input`.
- [ ] **Step 2: Run both.** Expected: FAIL.
- [ ] **Step 3: Implement `splitBlockTypes`, then `BlockMenuInput`.**
  - `BlockMenuInput` returns `props.renderDefault({...props, arrayFunctions: Functions})`.
  - `Functions` renders Sanity's `ArrayOfObjectsFunctions` with `schemaType={{...schemaType, of: addable}}`.
  - Beside it, a small 1px-bordered text button `Rarely used ▾` opens a Sanity UI `MenuButton` listing the `rare` types by title. Choosing one calls `onItemAppend(onValueCreate(type))`.
  - The button is hidden when `rare` is empty or `readOnly`.
- [ ] **Step 4: Group the blog body's insert menu.** Sanity always adds an "All" tab, so retired blog blocks stay reachable there until stage 4 converts and removes them. Add `options.insertMenu.groups: [{name: 'main', title: 'Rows & images', of: ['mediaRowSection', 'image', 'embed', 'gridSection']}]`. Leave the slash commands untouched.
- [ ] **Step 5: Run both tests.** `node scripts/test-studio-lib.mjs && node scripts/test-schema-shape.mjs` pass. Build passes, tsc ≤25.
- [ ] **Step 6: Commit.** `studio: page builder offers Media row, Text, Grid; rare blocks one click away`

---

### Task 6: Blog posts: Write and Details

**Files:**
- Modify: `studio/schemaTypes/blogPost.ts`
- Modify: `scripts/test-schema-shape.mjs`

**Interfaces:**
- Consumes: nothing new.

- [ ] **Step 1: Write the failing assertions.**
  - blogPost groups are `write` (default, title `Write`) and `details` (title `Details`).
  - `write` holds exactly `mainImage, title, body`, in that order.
  - `details` holds `category, excerpt, publishedAt`, then a collapsed fieldset `more` (title `More`) with `thumbnailImage, metaDescription, slug, author, audioNarration`.
  - `author.initialValue === 'Chris Rumeau'`.
  - `typeof publishedAt.initialValue === 'function'`, returning an ISO string.
  - `excerpt` has a `Rule.max(160)` warning.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Groups, fields reordered so `mainImage` (title `Header image`) and `title` come first, then `body` (title `Post`).
  - Titles: `Card image - the /blog index` → `Card image`, `Excerpt - shown under the title on /blog` → `Excerpt`, `Search & social description - not shown on the site` → `Search description`, `Audio narration - your voice reading the post` → `Audio narration`. Explanations move to `description`.
  - `category` becomes horizontal radios.
  - `publishedAt.initialValue: () => new Date().toISOString()`, with the description "Set to today when the post is created. Change it if you publish later." This is a deliberate simplification of "filled in on publish": a custom publish action is more machinery than stage 1 needs.
  - `author.initialValue: 'Chris Rumeau'`.
- [ ] **Step 4: Run it.** Schema test passes, build passes, tsc ≤25.
- [ ] **Step 5: Commit.** `studio: blog posts open on Write; details folded`

---

### Task 7: The look

**Files:**
- Create: `studio/theme.ts`
- Create: `studio/components/StudioLook.tsx` (layout wrapper with a global stylesheet)
- Create: `studio/components/StudioLogo.tsx`
- Modify: `studio/sanity.config.ts` (`theme`, `icon`, `studio.components.layout` / `logo`)

**Interfaces:**
- Produces: `theme` (from `buildLegacyTheme`), `StudioLook(props: LayoutProps)`, `StudioLogo()`.

No automated test: the look exists only in a rendered Studio. The verification step is the build plus a list for Chris to check (Task 8).

- [ ] **Step 1: Theme.** `buildLegacyTheme` with the brand/primary and focus colours set to navy `#002885`, and everything else Sanity's defaults, so light and dark both stay legible.
- [ ] **Step 2: Logo.** `StudioLogo` renders the text "RDC" in Studio's own font, weight 700. The title stays `Rumeau Design Co`. Chris can supply an SVG mark later; note that in a comment.
- [ ] **Step 3: Stylesheet.** `createGlobalStyle` from styled-components, rendered by `StudioLook` before `props.renderDefault(props)`. Rules:
  - `border-radius: 0` on Sanity UI cards, buttons, inputs, menus, popovers, dialogs, badges and tabs (`[data-ui="Card"]`, `[data-ui="Button"]`, `[data-ui="TextInput"]`, `[data-ui="Menu"]`, `[data-ui="Popover"]`, `[data-ui="Dialog"]`, `[data-ui="Badge"]`, `[data-ui="Tab"]` and their inner border elements). Avatars stay round.
  - Selected and pressed states (`[data-selected]`, `[aria-pressed="true"]`, `[aria-selected="true"]`) show a solid 1px `var(--card-fg-color)` edge with no fill change beyond Sanity's.
  - The document footer's Publish button gets a 3px bottom edge, the only one in the Studio.
  - Inside `@media (pointer: coarse)`, buttons, tabs, menu items, text inputs and list pane items get `min-height: 40px`.
  - A top-of-file comment states the house rule (opaque 1px selection, the heavy edge only on Publish) and warns that these selectors target Sanity UI internals and may need touching after a Sanity upgrade.
- [ ] **Step 4: Verify.** Build passes, tsc ≤25. In the built `studio/dist`, grep for `pointer: coarse` to confirm the stylesheet shipped.
- [ ] **Step 5: Commit.** `studio: house look - navy accent, square corners, 1px selection, touch sizes`

---

### Task 8: Docs, final checks, and going live

**Files:**
- Modify: `EDITING.md`
- Modify: `DEAD.md` (new "Studio stage 1" entry)
- Modify: `HOW-IT-RUNS.md`, only if it names Vision, Fonts as a tool, the Preview tab or branch Studio deploys.

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: EDITING.md.**
  - Remove the "Your edits are safe from the migration" section, since that workflow was cut (see DEAD.md).
  - Remove "Before going live on rumeaudesign.co", which describes a done step.
  - Replace "Seeing changes live": publishing triggers a rebuild that takes about 2 minutes, and a newer publish cancels an older build.
  - Add a short "Where things are" list: Projects / Pieces / Sketches, Pages / Blog, Site settings (with Fonts, Tags, Contact form inside), Click to edit, Alt text.
  - Rename every Presentation mention to "Click to edit".
- [ ] **Step 2: DEAD.md.** Record what was removed and why: Vision (developer query console), the Preview view beside forms (Click to edit covers it), the Fonts top-bar tool (moved into Site settings), the page-type badge, `claude/**` Studio deploys. Name the commit.
- [ ] **Step 3: Full check.** All of these must pass:
  - `node scripts/test-workflows.mjs`
  - `node scripts/test-studio-lib.mjs`
  - `node scripts/test-schema-shape.mjs`
  - `cd studio && npx sanity build --yes && npx tsc --noEmit -p . | grep -c "error TS"` (≤25)
  - the site's `npm run build` (untouched code, but it confirms nothing in `src/` read a removed export)

  Paste the output summary into the final report.
- [ ] **Step 4: Commit and push the branch.** `docs: Studio stage 1 in EDITING and DEAD`
- [ ] **Step 5: Go live.** Chris approved stage 1 going straight to live. Merge the branch into `main` (`git fetch origin main && git checkout main && git merge --no-ff claude/hopeful-mccarthy-druge8 && git push origin main`), then watch the "Deploy Sanity Studio" run with `gh api repos/tegix62/rdc/actions/workflows/deploy-studio.yml/runs?per_page=1` until it concludes. Report its conclusion and the `verify-studio-deploy` step result.
- [ ] **Step 6: Hand Chris a check list** for the live Studio, on phone and desktop:
  1. A piece opens on its six-field form, not an empty tab.
  2. A project opens on Page, and Tile & details holds the rest.
  3. Site settings opens, and Fonts / Tags / Contact form are inside.
  4. The alt-text count matches the tool's list.
  5. Rarely used blocks add from the small button.
  6. Corners are square, selection is 1px, and Publish has the one heavy edge.
  7. Tap targets feel right on the phone.
