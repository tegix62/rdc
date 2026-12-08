# Room decks, stage 3: the composer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chris writes, previews, steers (Deal / Reshape / Lock) and publishes room updates from the Studio Rooms tool, and rewrites a room's labels, phase names and deck settings in a "Words" panel.

**Architecture:** The preview is the client drawing itself. An admin route returns the room JSON a client would get, as if the draft update were published. Studio feeds that JSON through the same path as the client page (`toDeckRoom` → `composeRoom` → `renderPages` / `renderPhone`), with Chris's unsaved typing laid over it. The result goes into an iframe with `room.css`. Layout steering is a pure module that rewrites `layout_json`. Everything new on the server reuses stage 1's store functions; the few routes added are admin-only (behind Access).

**Tech Stack:** TypeScript, Cloudflare Pages Functions + D1 + R2, Sanity Studio (React), node test scripts with `checker()`, Playwright on the rooms demo (sql.js).

**Spec:** `docs/superpowers/specs/2026-12-08-room-decks-design.md` (§7 is this stage; §3 seeds and control; §5 settings; §1 labels).

## Global Constraints

- Tool UI follows Chris's Studio style: hard edges, 1px boxes, opaque 1px selection, compact; the heavy bottom edge only on Publish. Use `studio/tools/ui.tsx` (`btn`, `row`, `label`, `Cell`) rather than new styling.
- The composer's arrangement on screen comes from the mockup Chris picks (Task 4). No visual element outside that pick and the existing tool vocabulary.
- Private room material never goes to the public Sanity dataset or the static build: the composer talks only to `/api/rooms-admin` (behind Cloudflare Access).
- The preview must draw with the exact client code (`src/lib/rooms/deck/`, `src/styles/room.css`): no second renderer, no preview-only drawing rules.
- "`layout_json` stores `{seed, pages: {key: seed}, locks: [key]}`" plus `phoneSeed` (stage 1's `Layout`). **Deal** reseeds every unlocked page of the update; **Reshape** reseeds one page and re-flows the pages after it; **Lock** keeps a page's seed through Deal.
- Labels and phase names: "edited in the room editor ("Words" panel), with the defaults shown as placeholders". An empty label falls back to its default (stage 1 `mergeLabels`).
- No model identifiers in commits or repo text. Never push to `main`.

## Review Focus

1. **Preview and client drawing differ** for the same published update (a field mapped in one path but not the other): the preview of a published update must render byte-identical pages to the client's. Pinned in Task 2.
2. **A draft leaks to a client** (its words, its sketches, its questions) before Publish, including through `/files/<n>` of a sketch attached only to the draft. Pinned in Task 1.
3. **Lock then Deal** changes a locked page, or Reshape on page 2 changes page 1. Pinned in Task 2.
4. **Typing, then leaving the update** (switching rooms, closing the composer) loses the last words typed. Pinned in Task 6 (browser).
5. **Preview images that cannot load** (Access cookie blocked, file missing): the preview shows the numbered stand-in box, never a broken-image icon or a blank page. Pinned in Task 5.

---

### Task 1: Admin routes for the composer

**Files:**
- Modify: `src/lib/rooms/clientRoutes.ts` (add `previewData`), `src/lib/rooms/adminRoutes.ts`, `src/lib/rooms/store.ts` (add `deleteDraftQuestion`)
- Test: `scripts/test-rooms-admin.mjs`, `scripts/test-rooms-client.mjs`

**Interfaces:**
- Produces: `previewData(db, room, updateId: number) → RoomData` (as `loadData`, but the given update counts as published; no viewer, `picks: []`).
- Produces routes, all under `/api/rooms-admin`:
  - `GET /rooms/:id/preview?update=<updateId>` → `roomView(previewData(...), status)` where status is the room's own, except `pitch` and `off` preview as `active`.
  - `GET /rooms/:id/files/:number` → the item's client (watermarked) version; `GET /rooms/:id/arena/:number` → the board block's image. Same headers as the client file route (`nosniff`, sandbox CSP).
  - `DELETE /notes/:id` → removes a question only while its update is a draft and nobody answered it; otherwise 400 `"Only an unanswered question on a draft can be removed."`.

- [ ] **Step 1: Write the failing tests** (admin):

```js
check('preview shows the draft update', view.updates.some((u) => u.number === draft.number && u.words.includes('Draft words')))
check('preview of a pitch room draws as active', pitchPreview.status === 'active')
check('preview has no picks and no emails', JSON.stringify(view).indexOf('@') === -1)
check('admin file route serves the client version', (await get(`/rooms/${rid}/files/${n}`)).status === 200 && servedKey === clientKey)
check('question on a draft can be removed', (await del(`/notes/${qid}`)).status === 200)
check('answered question cannot be removed', (await del(`/notes/${answeredQid}`)).status === 400)
check('question on a published update cannot be removed', (await del(`/notes/${pubQid}`)).status === 400)
```

  and (client), Review Focus 2:

```js
check('a draft update never reaches the client', !clientView.updates.some((u) => u.number === draft.number))
check('a sketch attached only to a draft is not served to the client', (await clientGet(`/for/${slug}/files/${draftSketch}`)).status === 404)
check('a draft question is not in the client JSON', !JSON.stringify(clientView).includes('Draft question'))
```

- [ ] **Step 2: Run** `node scripts/test-rooms-admin.mjs` and `node scripts/test-rooms-client.mjs`. Expected: the new checks FAIL (404 routes; the client ones may already pass, which confirms stage 1, and stay as guards).
- [ ] **Step 3: Implement** `previewData`, the three routes and `deleteDraftQuestion(db, noteId)`. `previewData` builds the published-id set from published updates plus `updateId`, then filters exactly as `loadData` does.
- [ ] **Step 4: Run both tests.** Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): admin preview, admin file routes, remove a draft question`.

### Task 2: Steering and the preview context (pure)

**Files:**
- Create: `src/lib/rooms/deck/steer.ts`, `src/lib/rooms/deck/fromView.ts`
- Modify: `src/scripts/room/room.ts` (import `toDeckRoom` from `fromView.ts` and re-export it)
- Test: `scripts/test-rooms-deck-steer.mjs` (new; add to `.github/workflows/build-check.yml` after `test-rooms-controller`)

**Interfaces:**
- Consumes: `Layout` from `deckData.ts`; `seedFor`, `rng` from `grid.ts`; `composeRoom`, `renderPages`, `renderPhone`, `Ctx`.
- Produces in `steer.ts`, where `rand: () => number` returns a whole number from 0 to 2^32 − 1:
  - `layoutOf(u: DeckUpdate) → Layout`: `u.layout`, or `{seed: u.number*7919+1, pages: {}, locks: [], phoneSeed: 0}`.
  - `deal(l: Layout, rand) → Layout`: new `seed` and `phoneSeed`; `pages` keeps only locked keys.
  - `reshape(l: Layout, key: string, rand) → Layout`: `pages[key] = rand()`; refuses a locked key (returns `l` unchanged).
  - `toggleLock(l: Layout, key: string, currentSeed: number) → Layout`: lock = add to `locks` and pin `pages[key] = currentSeed`; unlock = remove from `locks`, keep the pin until the next Deal.
- Produces in `fromView.ts`:
  - `toDeckRoom(v)`, moved unchanged from `room.ts`.
  - `previewCtx(view, opts: {labels?, draft?: {number: number} & Partial<DeckUpdate>, picks?: number, base?: string}) → Ctx`: the client's context with `canWrite: false`, the draft's typed fields laid over its update, and `picks` = the first N sketch numbers of the draft ("show as client with N picks").

- [ ] **Step 1: Write the failing tests:**

```js
check('deal changes every unlocked page', changed(pagesBefore, pagesAfterDeal).every((k) => !locks.includes(k)) && changed(...).length > 0)
check('lock then deal keeps the locked page', html(pageOf(afterDeal, '2:1')) === html(pageOf(before, '2:1')))
check('reshape page 2 leaves page 1 alone', html(pageOf(afterReshape, '2:1')) === html(pageOf(before, '2:1')))
check('reshape a locked page does nothing', reshape(locked, '2:1', r) === locked)
check('deal reaches the phone too', afterDeal.phoneSeed !== before.phoneSeed)
check('preview of a published update draws exactly what the client draws', renderPages(composeRoom(...previewCtx(view))) === renderPages(composeRoom(...clientCtx(view))))
check('typed words show before saving', text(renderPages(..., previewCtx(view, {draft: {number: 2, words: ['Typed now']}}))).includes('Typed now'))
check('show as client with 3 picks', previewCtx(view, {picks: 3}).picks.size === 3)
```

  The client context in the parity check is built the way `room.ts` builds it (labels from the view, empty answers).
- [ ] **Step 2: Run** `node scripts/test-rooms-deck-steer.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `steer.ts` and `fromView.ts`. Move `toDeckRoom` without changing it, then run `node scripts/test-rooms-controller.mjs` to prove the move.
- [ ] **Step 4: Run** the steer and controller tests. Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): deal, reshape, lock and the preview context`.

### Task 3: Uploads record their size

**Files:**
- Modify: `studio/lib/roomsWatermark.ts`, `studio/tools/RoomsTool.tsx` (`ItemsPane.upload`)
- Test: `scripts/test-rooms-demo.mjs` (extend)

**Interfaces:**
- Produces: `makeClientVersion(file, opts) → Promise<{file: File; width: number; height: number}>`: the client version's own pixel size (the disclaimer strip included). Every caller updated.
- `upload(files, kind, opts?: {updateId?: number})`: sends `width`, `height` and, when given, `updateId` on each sketch.

- [ ] **Step 1: Write the failing demo check:** after uploading two sketches through the demo Studio, `GET /rooms/:id` lists them with `width > 0 && height > 0`.
- [ ] **Step 2: Run** `node scripts/build-rooms-demo.mjs && node scripts/test-rooms-demo.mjs`. Expected: that check FAILS (null sizes).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run again.** Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): sketches record their size on upload`.

### Task 4: Composer mockup (a stop for Chris)

**Files:** a private artifact (not in the repo); a one-line note in the spec's §8 under stage 3 when sent.

- [ ] **Step 1:** Mock up the composer in the Studio tool's own vocabulary (1px boxes, `btn` buttons, 12px sans), with plainly marked stand-ins: the form (phase, date, words, next, sketches, moodboard switch, Loom, quote, questions, agreed / asked picks, settings), the preview (desktop pages stacked + phone column, page selection with Reshape and Lock, Deal, the picks toggle) and Publish. Show two or three arrangements (e.g. form left / preview right; preview on top with form below; a tabbed form beside a full-height preview). Also show the Words panel once.
- [ ] **Step 2:** Publish it privately and give Chris the link. Tasks 5–7 build the arrangement he picks; if he picks none, stop.

### Task 5: The preview

**Files:**
- Create: `studio/tools/rooms/DeckPreview.tsx`, `studio/tools/rooms/previewImages.ts`
- Test: `scripts/test-rooms-composer-browser.mjs` (new; Task 6 extends it)

**Interfaces:**
- Consumes: `previewCtx`, `toDeckRoom` (Task 2); `GET /rooms/:id/preview` and the admin file routes (Task 1).
- Produces: `<DeckPreview view={RoomView} ctxOpts={...} selected={string|null} onSelect={(key) => void} />`: an iframe (`srcdoc`) holding `room.css` (imported with `?raw`), the site fonts and tokens, then the rendered desktop pages and a phone column 390px wide. The iframe is inert to clicks except on a page frame, which reports its `data-key`. The selected page gets a 1px ink outline drawn by the tool, outside the page, never inside the drawing.
- A **Lines** toggle (spec §5: "a Rooms-tool-only view aid") overlays the trial's baseline and module guides on the preview pages. It is injected into the iframe only and never ships in `room.css`.
- `previewImages.ts`: `imageMap(roomId, numbers) → Map<string, string>` (`/for/<slug>/files/<n>` and `/arena/<n>` → blob URLs fetched with credentials). Any src it cannot fetch is swapped for the renderer's stand-in (the `.stand` box with the number), never left broken (Review Focus 5).

- [ ] **Step 1: Write the failing browser test** (demo, chromium locally; all three engines in `test-rooms-deck.yml`):

```js
check('preview draws desktop pages and a phone column', framesIn(preview) >= 2 && phoneIn(preview))
check('preview uses room.css (62:35 pages)', ratioOk)
check('a sketch the preview cannot fetch shows its numbered stand-in', standCount >= 1 && brokenImgs === 0)
check('clicking a page selects it', selectedKey === '2:1')
check('Lines draws guides in the preview only', guidesInPreview > 0 && !roomCssHasGuides)
```

- [ ] **Step 2: Run.** Expected: FAIL (no composer yet).
- [ ] **Step 3: Implement** `DeckPreview` and `previewImages`, mounted in the room editor behind a temporary "Preview" button so the test can reach it. Task 6 replaces that button.
- [ ] **Step 4: Run.** Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): the composer preview draws with the client code`.

### Task 6: The composer

**Files:**
- Create: `studio/tools/rooms/Composer.tsx`
- Modify: `studio/tools/RoomsTool.tsx` (an "Updates" list in the room editor with **New update**; opens the composer)
- Test: `scripts/test-rooms-composer-browser.mjs`

**Interfaces:**
- Consumes: the routes `POST /rooms/:id/updates`, `PATCH /updates/:id`, `POST /updates/:id/publish`, `POST /rooms/:id/notes` (`isQuestion`, `updateId`), `POST /notes/:id/update`, `DELETE /notes/:id`, `POST /items/:id/update`, `POST /rooms/:id/items` (Loom with `updateId`); `deal` / `reshape` / `toggleLock` (Task 2); `upload(..., {updateId})` (Task 3); `DeckPreview` (Task 5).
- The fields are the spec §7 steps 1–5 in that order. The phase defaults to the current phase.
- **Saving:** a **draft** saves each field on blur and on leaving the composer (unmount). A **published** update holds edits locally until "Publish changes", because every PATCH to it is live. The preview updates as Chris types, from local state, before anything saves.
- Deal / Reshape / Lock write `layout_json` at once (a draft), or with "Publish changes" (a published update). Each button names its page ("Reshape page 2").
- The §5 settings for this update are written to `settings_json` as a partial override. "Room default" clears that key.

- [ ] **Step 1: Write the failing browser tests:**

```js
check('New update opens on the current phase', phaseSelectValue === currentPhaseName)
check('typed words show in the preview before saving', previewText.includes('Words typed now'))
check('words survive leaving and reopening the composer', reopenedWords === 'Words typed now')   // Review Focus 4
check('a question added appears in the preview with Yes / No', previewHas('[data-answer]'))
check('Deal changes the pages; a locked page stays', pageHtml('3:1') !== before1 && pageHtml('3:2') === lockedBefore)
check('the client does not see the draft', !(await clientText()).includes('Words typed now'))
check('Publish puts it in the client room', (await clientText()).includes('Words typed now'))
check('editing a published update waits for Publish changes', !(await clientText()).includes('Edited') && afterPublishChanges.includes('Edited'))
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the composer in the arrangement Chris picked (Task 4).
- [ ] **Step 4: Run** the composer test, `test-rooms-demo.mjs` and `test-rooms-deck-browser.mjs`. Expected: all passed.
- [ ] **Step 5: Commit** `feat(rooms): write, steer and publish updates in the Rooms tool`.

### Task 7: The Words panel

**Files:**
- Create: `studio/tools/rooms/WordsPanel.tsx`
- Modify: `studio/tools/RoomsTool.tsx` (a "Words" section in the room editor)
- Test: `scripts/test-rooms-composer-browser.mjs` (extend)

**Interfaces:**
- Consumes: `PATCH /rooms/:id` (`labels_json`, `deck_json`), `PATCH /phases/:id` (name), `DEFAULT_LABELS` and `mergeLabels` (`deckData.ts`).
- One row per label key in `DEFAULT_LABELS` order: the room's text, with the template-or-default text as the placeholder, saved on blur. An empty field removes the override. Labels with `{n}`-style slots show the slot names under the field.
- Phase names in job order, renamed on blur.
- Room-wide deck settings (lattice, type, inside a set, media row) written to `deck_json`.

- [ ] **Step 1: Write the failing browser tests:**

```js
check('every label has a row, defaults as placeholders', rows === 48 && placeholderOf('next') === 'What happens next')
check('a rewritten label shows in the client room', (await clientText()).includes('Coming up'))
check('clearing it brings the default back', (await clientText()).includes('What happens next'))
check('a renamed phase shows in the strip', (await clientText()).includes('Pick a direction'))
check('switching the room to Rail redraws the preview on Rail', previewLattice === 'rail')
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** every browser test and `npm run build`. Expected: all passed; the build is clean.
- [ ] **Step 5: Commit** `feat(rooms): the Words panel`. Add `test-rooms-composer-browser.mjs` to `test-rooms-deck.yml` for all three engines.

---

## Execution notes

- Order: Tasks 1–3 need no visual decision. Task 4 stops for Chris. Tasks 5–7 follow his pick.
- The demo (`node scripts/build-rooms-demo.mjs`) is how Chris tries the composer before it touches a real room.
