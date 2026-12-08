# Room decks, stage 2: the client room — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/for/<company>` draws the room as the approved deck (desktop pages stacked downward) and the phone scroll, from `room.json`, with Yes / No and Pick wired to the client routes, and the three-column page deleted.

**Architecture:** A pure, DOM-free module `src/lib/rooms/deck/` turns the room view into pages (desktop) or blocks (phone), then into HTML strings. Stage 3's Rooms tool preview will call the same functions. A thin controller (`src/scripts/room/room.ts`) fetches `room.json`, holds the viewer's picks and answers, re-renders, and handles taps. One stylesheet, `src/styles/room.css`, serves both. The trial's dealer is ported, not redesigned.

**Tech Stack:** TypeScript (node runs `.ts` directly for tests), Astro page shell, plain DOM, Playwright (Chromium, Firefox, WebKit) against the sql.js rooms demo.

**Spec:** `docs/superpowers/specs/2026-12-08-room-decks-design.md` (§1, §3, §4, §5, §6, §8 stage 2). Visual reference: `docs/superpowers/specs/room-decks-trial/index.html`. Where they differ, the spec wins. Where the spec is silent on a look, the trial wins.

## Global Constraints

- No transparency anywhere: no `rgba`, `opacity` < 1, `transparent` fills or translucent borders. Use flat colours only.
- Hard square edges and no rounded corners. 1px boxes go only round sketch cells, media slots, video and buttons. Selection is opaque.
- Hairline rules are off and fixed: no `.rule` elements, no `border-top` dividers between rows or pieces. The current-phase underline in the strip stays.
- Colours and fonts come from the site: `--color-ink`, `--color-navy`, `--color-navy-dark`, `--color-gray`, `--font-heading`, `--font-body`. The stand-in grey is `#c9c9c9`.
- Every client-facing string the module draws comes from `ctx.labels` (merged labels), apart from Chris's own text and data. No English literal is drawn from render code.
- Sketches, board blocks, logo marks and portfolio lead images are always contained (`object-fit: contain`) with air round them. Nothing is cropped.
- The layout must not change under the client: `compose` and `phoneOrder` never read picks or answers.
- Desktop: a frame is 62 × 35 units, `--u = 100cqw / 62`, 2-unit margins, strip at y = 1, field rows at tops 5 / 15 / 25, 8 high. Phone: `--u = 100cqw / 32`, a 28-unit field in 2–3 columns, 2-unit gutters.
- The phone view applies below 700 px wide, the deck above.
- Function requests: none beyond `room.json`, the images shown, and the existing POST routes (`picks`, `answer`, `referral`, `feedback`).
- Private content never reaches the static build. The page stays an empty shell.

## Review Focus

1. **Text longer than the estimate**, from a long paragraph, a long company name or a long phase name: text must stay inside its piece. Expect a piece taller than its region to move to a page of its own, and words longer than one field to split by paragraph across pages. Pinned by Task 1's long-words test and Task 4's browser overflow check.
2. **Items with no width or height** (demo uploads, older items): drawn at 1:1 and contained, never stretched. Pinned in Task 1.
3. **An update with nothing optional** (no video, no set, no quote, no next, empty words): it still deals, with no empty pieces and no crash. Pinned in Task 1.
4. **Strings with markup in them** (a company called `<b>&Co`, a question containing `"`): escaped everywhere, in attributes too. Pinned in Task 2.
5. **Answering, then reloading**: the answer shows after reload; pages keep their seeds; a tap on Yes while a request is in flight cannot double-post. Pinned in Task 3 (controller test) and Task 4 (browser).

---

### Task 1: The dealer (`src/lib/rooms/deck/`, no DOM)

**Files:**
- Create: `src/lib/rooms/deck/types.ts`, `src/lib/rooms/deck/grid.ts`, `src/lib/rooms/deck/cluster.ts`, `src/lib/rooms/deck/compose.ts`, `src/lib/rooms/deck/phone.ts`
- Test: `scripts/test-rooms-deck-compose.mjs` (add to `build-check.yml` after `test-rooms-view.mjs`)

**Interfaces:**
- Consumes: from `src/lib/rooms/deckData.ts`: `DeckSettings`, `Layout`.
- Produces (types.ts):
  - `Tile = {key: string; label: string; number: number; src: string | null; ratio: number; source: 'item' | 'board' | 'project'; href?: string}`. `key` is `"<update>:<label>"`. `label` is `"9"` for an item and `"M3"` for a board block. `ratio` is width/height, or 1 when either is missing or 0.
  - `DeckUpdate`: one entry of `roomView().updates` (number, phase, dateLabel, words[], next, loom, quote, setSource, settings, layout, items, questions, agreed, asked).
  - `DeckRoom = {company: string; status: 'pitch' | 'active' | 'closed'; phases: {name: string; status: 'done' | 'current' | 'upcoming'}[]; board: {number: number; title: string | null; anchor: boolean; src: string}[]; files: {number: number; caption: string | null; src: string}[]; ask: {reviewUrl: string} | null; intro: string | null; scope: {deliverables: string | null; revisions: string | null; processLine: string | null} | null}`.
  - `Region = {x, y, w, h, g0, g1, r0, r1, rail: boolean}`, in units.
  - `Placed = {kind: PieceKind; R: Region; fit: {h?: number; w?: number; take?: number; cap?: number; mode?: 'grid' | 'cluster'; k?: number; tw?: number; th?: number; gap?: number; per?: number; cols?: {s: number; w: number}[]}; from?: number; para?: [number, number]}`.
  - `PieceKind = 'words' | 'video' | 'set' | 'quote' | 'decisions' | 'progress' | 'next' | 'files' | 'ask'`.
  - `Page = {type: 'cover' | 'page' | 'media'; update: number; key: string; seed: number; lay: Placed[]; tiles: Tile[]}`.
  - `Block = {kind: 'cover' | 'video' | 'set' | 'quote' | 'media' | 'questions' | 'asked' | 'agreed' | 'progress' | 'next' | 'files' | 'ask' | 'end'; variant: number}`.
- grid.ts: `LATTICES`, `rect(lattice, g0, g1, r0, r1): Region`, `rng(seed): () => number`, `seedFor(layout: Layout | null, update: number, key: string): number`, `cpl(w)`, `linesOf(text, w)`, `headH(text, w)`, `parasH(ps, w)`.
- cluster.ts: `cluster(tiles: {ratio: number}[], W: number, H: number, gap: number): {i: number; x: number; y: number; w: number; h: number}[]`. This is the interface the spec offers to the separate cluster work.
- compose.ts: `tilesFor(u: DeckUpdate, room: DeckRoom): Tile[]`, `compose(u: DeckUpdate, room: DeckRoom, settings: DeckSettings, layout: Layout | null): Page[]`, `composeRoom(room: DeckRoom, updates: DeckUpdate[]): Page[]` (oldest first, each update with its own settings and layout).
- phone.ts: `phoneOrder(u: DeckUpdate, room: DeckRoom, settings: DeckSettings, layout: Layout | null): Block[]`, `phoneSetColumns(n: number): 2 | 3 | 4`, `chunk15<T>(xs: T[]): T[][]`.

Port from the trial: `LAT`, `rect`, `rng`, `split`, `perms`, `need`, `setFit`, `cluster`, `compose`, the cover's choices, and `phReport`'s order. Keep the trial's numbers: thresholds 0.3 / 0.35 / 0.55 / 0.45; `cpl = floor(w / (0.455 × 0.75))`; up to 4 pieces beside the set; pieces after the set share only the page where it ends; 160 tries; 24 permutations. Rulings already made in this plan:

- **Seeds.** `seedFor` uses `layout.pages[key]` when present. Otherwise it derives the seed from `layout.seed`, or from the update number when the layout is null, and the key, as the trial's `seedOf` does. This is deterministic, so every viewer sees the same pages.
- **The cover holds the words; no duplicate words piece.** The trial drew the words on the cover and again in a words piece. In the build the cover carries the words when `parasH` fits its text region. When it doesn't, the cover shows only the title, sub-line and date, and a `words` piece (heading = phase name) joins the order. Words longer than one full field split by paragraph into several `words` pieces (`para: [from, to]`).
- **Answer height is fixed.** A question needs `1 + lines + 2` units whether or not it is answered, so answering never reflows a page.
- **Order.** `[loom && 'video', words-if-not-on-cover, 'set', quote && 'quote', (questions|asked|agreed) && 'decisions', 'progress', next && 'next']`. A closed room puts `'files'` first and `'ask'` last when `room.ask`. `progress` is left out when `room.phases` is empty.
- **The set.** It comes from `u.items` filtered to `sketch | image`. With `setSource = 'board'` it comes from `room.board` instead (anchors first, labels `M<n>`, `source: 'board'`). With no tiles there is no set and no media page.
- **Inside a set.** `settings.inside` 'grid' / 'cluster' forces the mode. 'dealt' picks cluster for a board set, otherwise `pick(rng, ['grid','grid','cluster'])` seeded by `"<u>:mode"`.
- **Media page.** It follows the page where the set ends when `settings.media !== 0`. The page carries no tile choice: render fills slots from picks at draw time.

- [ ] **Step 1: Write the failing tests** in `scripts/test-rooms-deck-compose.mjs`. Use the `checker()` style of `scripts/lib/fake-d1.mjs` and a fixture builder `upd({n, items, words, loom, quote, questions, next, setSource})`:

```js
// determinism and seeds
check('same input, same pages', JSON.stringify(compose(u, room, S, null)) === JSON.stringify(compose(u, room, S, null)))
const p1 = compose(u, room, S, null), key = p1[1].key
const forced = compose(u, room, S, {seed: 1, pages: {[key]: 42}, locks: [], phoneSeed: 0})
check('a stored page seed is used', forced[1].seed === 42)
check('answers never move a page', JSON.stringify(compose(u, room, S, null)) === JSON.stringify(compose(answeredCopy(u), room, S, null)))
// geometry, for every page of 3, 20, 36 and 100 sketches, six and rail, 30 seeds each
check('no two pieces overlap', everyPage((pg) => noOverlap(pg.lay.map((l) => l.R))))
check('every piece inside the field', everyPage((pg) => pg.lay.every(({R}) => R.x >= 2 && R.x + R.w <= 60 && R.y >= 5 && R.y + R.h <= 33)))
check('each sketch dealt exactly once', everyUpdate((pages, u) => sameMultiset(dealtLabels(pages), u.items.map((i) => String(i.number)))))
check('a set ends at 55% full or more (or 4 or fewer left)', everySetEnd((f, left) => left <= 4 || f.take / f.cap >= 0.55))
check('nothing after the set shares a page it spills from', ...)
check('a text piece fits its region', everyPage((pg) => pg.lay.every((l) => l.fit.h == null || l.fit.h <= l.R.h)))
// input classes (Review Focus 1-3)
check('missing width/height -> ratio 1', tilesFor(upd({items: [{number: 1, kind: 'sketch', width: null, height: null}]}), room)[0].ratio === 1)
check('6000-char words split across pages, each part fits', ...)
check('bare update deals: cover + progress only', kinds(compose(upd({}), room, S, null)).join() === 'cover|progress')
check('board set: labels M<n>, anchors first', tilesFor(upd({setSource: 'board'}), boardRoom).map((t) => t.label).slice(0, 2).join() === 'M3,M7')
check('closed room: files first, ask last', ...)
// cluster
check('cluster: inside the box, no overlaps, ratios kept', clusterProps(cluster(tiles(15), 28, 35, .6), 28, 35))
// phone
check('phone columns 2/3/4 at 6/30/31', [6, 30, 31].map(phoneSetColumns).join() === '2,3,4')
check('phone order', phoneOrder(full, room, S, null).map((b) => b.kind).slice(0, 3).join() === 'cover,video,set')
check('chunks of 15', chunk15(Array(100).fill(0)).map((c) => c.length).join() === '15,15,15,15,15,15,10')
```

- [ ] **Step 2: Run it and watch it fail.**
  Run: `node scripts/test-rooms-deck-compose.mjs`
  Expected: FAIL with `Cannot find module '../src/lib/rooms/deck/compose.ts'`.

- [ ] **Step 3: Implement `grid.ts`, `cluster.ts`, `compose.ts`, `phone.ts`** with the signatures above, ported from the trial with the rulings listed.

- [ ] **Step 4: Run it and watch it pass.**
  Run: `node scripts/test-rooms-deck-compose.mjs`
  Expected: `All checks passed.` (or the checker's equivalent), 0 FAIL.

- [ ] **Step 5: Add the test to `.github/workflows/build-check.yml`** after `test-rooms-view.mjs`, then commit: `git commit -m "Room decks: the dealer, pure and seeded (desktop pages, phone order, cluster)"`.

### Task 2: Drawing (`render.ts`) and the labels it needs

**Files:**
- Create: `src/lib/rooms/deck/render.ts`
- Modify: `src/lib/rooms/deckData.ts` (new label keys), `scripts/test-rooms-deckdata.mjs` (count and new keys)
- Test: `scripts/test-rooms-deck-render.mjs` (add to `build-check.yml`)

**Interfaces:**
- Consumes: Task 1's types, `compose`, `phoneOrder`, `tilesFor`, `cluster`, `rect`; `fillLabel`, `LabelKey`.
- Produces:
  - `Ctx = {labels: Record<LabelKey, string>; room: DeckRoom; updates: DeckUpdate[]; picks: Set<number>; answers: Map<number, 'yes' | 'no' | null>; canWrite: boolean; pitchCards?: {title: string; href: string; src: string | null; ratio: number}[]}`.
  - `renderPages(pages: Page[], ctx: Ctx): string`: each page is `<section class="fr ..." data-key="<key>" data-update="<n>">`, holding the strip and its pieces. Each piece wrapper carries `data-piece="<kind>"` and an inline `left/top/width/height` in units.
  - `renderPhone(ctx: Ctx): string`: sticky `.pbar` then one `<section class="prep" id="u<n>">` per update, newest first.
  - `renderViewer(tiles: Tile[], at: number, ctx: Ctx, phone: boolean): string`: a dialog (`role="dialog" aria-modal="true"`).
  - `renderSheet(pages: Page[], ctx: Ctx): string`: the contact sheet, every page as a thumbnail (the same `renderPages` markup inside `.sheet .it`), plus What's included when `room.scope` has text.
  - `renderMenu(ctx: Ctx): string`: the phone menu, with every phase, the waiting count and What's included.
  - `renderPitch(ctx: Ctx, phone: boolean): string`.
  - `loomEmbed(url: string | null): string | null` (moved from room.ts).
  - Data hooks the controller relies on: `data-tile="<key>"`, `data-answer="<noteId>" data-v="yes|no"`, `data-change="<noteId>"`, `data-pick="<number>"`, `data-go="<update>"`, `data-sheet`, `data-wait`, `data-menu`, `data-close`, `data-step="-1|1"`, `data-form="referral|feedback"`.

New label keys and defaults. Wording comes from the old room page and spec §1. Keys missing from the spec table were needed so that no English is hard-coded: `sketch: 'Sketch'`, `moodboard: 'Moodboard'`, `video: 'Video'`, `pageOf: 'page {i} of {n}'`, `files: 'Your files'`, `downloadAll: 'Everything (.zip)'`, `review: 'Leave a Google review'`, `refer: 'Refer someone'`, `tellMe: 'Anything to tell me?'`, `send: 'Send'`, `thanksReferral: 'Thank you. Chris will reach out to them personally.'`, `thanksFeedback: 'Thanks. Only Chris sees this.'`, `whatsIncluded: 'What’s included'`, `youGet: 'You get'`, `rounds: 'Rounds'`, `sketchesVsFinals: 'Sketches vs. finals'`, `previous: 'Previous'`, `nextOne: 'Next'`, `letsWork: 'Let’s work'`, `allPages: 'Every page'`, `notFinal: 'Not final'`.

Drawing rulings:
- Cells and slots hold `<img src loading="lazy" decoding="async" alt="<sketch|moodboard> <label>">` with `object-fit: contain` inside the 1px box. A tile with no `src` shows the stand-in grey, contained at its ratio.
- The video piece is a Loom iframe at 16:9 (`title="<video>: <caption>"`). A non-Loom URL becomes a link. Closed rooms draw no video (Task 3 nulls it in the view).
- The number badge is navy when the viewer picked that tile, as in the trial.
- A question shows Yes / No buttons when unanswered and `canWrite` and not `locked`. Answered: `youSaidYes|youSaidNo`, plus `change` unless locked. Locked or closed: the answer text only, with no buttons.
- **Files and ask (interim):** drawn as plain text pieces in the existing heading and text styles: a heading plus links (`files` list with `downloadAll` when there are 2+ files; `ask` with `review`, `refer`, `tellMe` and their small forms). The spec puts their real look behind a mockup round (Task 5). These must not add new visual vocabulary.
- The strip follows the trial. Phases that have an update are `data-go` buttons. `youPicked` counts the viewer's picks among that update's tiles. `update` + `pageOf` gives "Update 2 · page 1 of 4" and opens the sheet. The waiting count covers every unanswered, unlocked question in the room; if there are none, `nothingNeeded`.
- Type settings: 'display' as the trial; 'two' adds class `two`; 'one' adds class `one` (Task 4's CSS sets one size throughout).

- [ ] **Step 1: Write the failing tests:**

```js
const ctx = demoCtx() // Halfmoon-like: 2 updates, 20 sketches, a question, agreed, asked, quote, loom
check('every page has its key', countMatches(renderPages(pages, ctx), /data-key="\d+:\w+"/g) === pages.length)
check('no default English when every label is overridden', (() => {
  const all = Object.fromEntries(Object.keys(DEFAULT_LABELS).map((k) => [k, `«${k}»`]))
  const html = renderPages(pages, {...ctx, labels: all}) + renderPhone({...ctx, labels: all})
  return !['A question for you', 'Yes', 'What happens next', 'Where we are', 'Tap one to see it bigger.', 'You picked'].some((s) => text(html).includes(s))
})())
check('markup in data is escaped, attributes too', (() => { const h = renderPages(pages, hostile(ctx)); return !h.includes('<b>&Co') && !/data-[a-z]+="[^"]*"[^ >]*"/.test(h) })())
check('unanswered question: Yes and No', has(renderPhone(ctx), 'data-answer="QID" data-v="yes"'))
check('answered: You said yes. + Change', has(renderPhone(answered(ctx, 'yes')), '«youSaidYes»|You said yes.') && has(..., 'data-change="QID"'))
check('locked: no buttons', !/data-(answer|change)=/.test(renderPhone(locked(ctx))))
check('closed: no Pick, no Yes/No', !/data-(pick|answer|change)=/.test(renderPages(pages, closedCtx) + renderViewer(tiles, 0, closedCtx, false)))
check('youPicked counts this update only', text(stripOf(page2)).includes('You picked 2'))
check('waiting count', text(renderPhone(ctx)).includes('1 question for you'))
check('phone: newest first, End of update', order(renderPhone(ctx), ['id="u2"', 'id="u1"']) && text(renderPhone(ctx)).includes('End of update 2'))
check('phone: 20 sketches -> 3 across', has(renderPhone(ctx), 'repeat(3,'))
check('images contained, lazy', every(imgs(renderPages(pages, ctx)), (i) => /loading="lazy"/.test(i)))
check('no rgba, no transparent', !/rgba\(|transparent|opacity:/.test(renderPages(pages, ctx) + renderPhone(ctx)))
check('no rule elements', !/class="rule"/.test(renderPages(pages, ctx)))
check('loomEmbed', loomEmbed('https://www.loom.com/share/0123456789abcdef0123') === 'https://www.loom.com/embed/0123456789abcdef0123' && loomEmbed('https://evil.test/x') === null)
check('pitch: cover and project set linking to /work/', /href="\/work\/[a-z-]+"/.test(renderPitch(pitchCtx, false)))
```

- [ ] **Step 2: Run them and watch them fail.**
  Run: `node scripts/test-rooms-deck-render.mjs && node scripts/test-rooms-deckdata.mjs`
  Expected: FAIL: module not found, and the deckdata label count is wrong.

- [ ] **Step 3: Add the label keys** to `DEFAULT_LABELS`. Update the key count in `test-rooms-deckdata.mjs` to 48.

- [ ] **Step 4: Implement `render.ts`** with the signatures and rulings above. Draw markup from the trial's `drawPiece`, `DRAW.cover`, `DRAW.media`, `strip`, `phReport`, `phSet` and `phoneHtml`, with every `.rule` removed.

- [ ] **Step 5: Run them and watch them pass.** Same command. Expected: 0 FAIL in both.

- [ ] **Step 6: Commit:** `git commit -m "Room decks: drawing to HTML, every word from labels"` (including the build-check line).

### Task 3: The view and the controller; the three-column page deleted

**Files:**
- Modify: `src/lib/rooms/view.ts` (add `phases`; closed rooms get `loom: null` per update and no board set)
- Rewrite: `src/scripts/room/room.ts`
- Modify: `src/pages/room-shell.astro` (comment only; same shell), `demo/rooms/main.tsx` (drop the "Portfolio sheet" view and `sheet` option)
- Test: extend `scripts/test-rooms-view.mjs`; create `scripts/test-rooms-controller.mjs` (node: drives the controller's pure state functions)

**Interfaces:**
- Consumes: Task 2's `render*`, `Ctx`; Task 1's `composeRoom`, `tilesFor`.
- Produces:
  - In the view: `phases: {name, status}[]` in job order (done → current → upcoming).
  - In room.ts:
    - `startRoom(root: HTMLElement, opts?: {base?: string}): void`, the same entry point the shell and demo already call.
    - Exported pure helpers for the node test: `nextAnswers(state, noteId, v): Map`, `waitingCount(updates, answers): number`, `toDeckRoom(view): DeckRoom`.

Controller rules:
- Mode: `matchMedia('(max-width: 699.98px)')`. Re-render on change.
- Desktop draws `renderPages(composeRoom(...))` and, on first load, scrolls to the first page of the newest update. Phone draws `renderPhone`.
- Tapping a tile opens `renderViewer` for that update's tiles. Arrow keys flip, Escape closes, focus moves to Close and returns to the tile afterwards. Pick POSTs `picks` `{number}` and updates `picks` from `{picked}`. Board and project tiles show no Pick.
- Yes / No POST `answer` `{noteId, answer}`; Change POSTs `{noteId, answer: null}`. The button is disabled while in flight and a second tap is ignored (Review Focus 5). On success the controller updates `answers`. Then it reloads `room.json` to pick up `locked`.
- `data-go` scrolls to the update's first page (desktop) or `#u<n>` (phone, offset by the strip). `data-wait` goes to the first open question. `data-sheet` opens the contact sheet overlay; a thumbnail scrolls to its page. `data-menu` opens the menu.
- Pitch: fetch the Sanity cards as the old page did (same query, public dataset), then `renderPitch`.
- `off` and errors: the old dead-end messages, unchanged.
- The client note-composer and two-tap Confirm are gone. Both routes stay on the server for now. *(Ruling: the spec's deck has no note-writing or Confirm; the spec's non-goals keep text and email as the channel.)*

- [ ] **Step 1: Write the failing tests.** View: `phases` order, and a closed room's update has `loom === null` and its board set gives no tiles. Controller: `waitingCount` ignores locked and answered questions; `nextAnswers` sets, then clears; `toDeckRoom` maps the view.
- [ ] **Step 2: Run them and watch them fail.**
  Run: `node scripts/test-rooms-view.mjs && node scripts/test-rooms-controller.mjs`
  Expected: FAIL on `phases` and the missing exports.
- [ ] **Step 3: Implement the view change and rewrite `room.ts`.** Delete every three-column function: `renderSheet`, `panelHtml`, `phaseNav`, `tiles`, `stageFor`, `decisionRow`, `noteRow`.
- [ ] **Step 4: Run them and watch them pass.** Run the room suite: `for f in scripts/test-rooms-*.mjs; do [ "$f" = scripts/test-rooms-demo.mjs ] || node "$f" || exit 1; done`. Expected: all pass.
- [ ] **Step 5: Build the demo:** `node scripts/build-rooms-demo.mjs`. Expected: writes `dist-demo/rooms-demo.html` with no esbuild errors.
- [ ] **Step 6: Commit:** `git commit -m "Room decks: the client room draws the deck; three-column page removed"`.

### Task 4: `room.css` and the three-engine browser checks

**Files:**
- Rewrite: `src/styles/room.css`. Port the trial's `.fr`, `.ph`/`.prep`, `.pbar`, `.ph-over`, `.stage`, `.sheet` and `.cell`/`.pc`/`.slotm`/`.vid` rules under `.room`, with every `.rule`, `.norules` and `border-top` divider removed, and using the site tokens.
- Create: `scripts/test-rooms-deck-browser.mjs`, `.github/workflows/test-rooms-deck.yml`
- Modify: `scripts/test-rooms-demo.mjs` (keep its data checks; add "the deck draws")

**Interfaces:**
- Consumes: Tasks 1–3, and `dist-demo/rooms-demo.html` (the Halfmoon demo through the real routes).
- Produces: `test-rooms-deck.yml`, which runs on changes to `src/lib/rooms/**`, `src/scripts/room/**`, `src/styles/room.css`, `demo/rooms/**` and the test files. It runs `npm ci`, builds the demo, installs Playwright 1.56.0 with chromium, firefox and webkit, then runs `BROWSER=<engine> node scripts/test-rooms-deck-browser.mjs` for each engine. The `NODE_OPTIONS` images-off line is the same as `test-layout.yml`.

Type settings in CSS:
- `display`: `--D = 6.5u` (desktop) / `4u` (phone), as the trial.
- `two`: `--D = --L`.
- `one`: every text style uses `--S` size and line. Headings keep weight 700. Display titles become `--S` at 700. Covers and panels still carry the scale through colour blocks.

- [ ] **Step 1: Write the browser test.** It opens the demo on Halfmoon at 1280 × 900 and at 390 × 844, and checks:

```js
check('desktop: pieces never overlap on any page', await page.$$eval('.fr', (frs) => frs.every((fr) => noOverlap([...fr.querySelectorAll('[data-piece]')].map((e) => e.getBoundingClientRect())))))
check('desktop: no text overflows its piece', await page.$$eval('[data-piece] .t, [data-piece] .h', (els) => els.every((e) => e.scrollHeight <= e.parentElement.getBoundingClientRect().height + 1)))
check('no sketch cropped', await page.$$eval('.cell img, .pc img, .slotm img', (is) => is.every((i) => getComputedStyle(i).objectFit === 'contain')))
check('lands on the newest update', await page.evaluate(() => document.querySelector('.fr[data-update="2"]').getBoundingClientRect().top < innerHeight))
check('viewer: opens, arrows flip, Escape closes, focus returns', ...)
check('Pick in the viewer -> You picked goes up', ...)
check('Yes -> You said yes. ; Change -> Yes/No again ; survives reload', ...)
check('phone: no sideways scroll', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
check('phone: strip stays at the top after scrolling', ...)
check('phone: Menu lists all 7 phases, Close closes', ...)
check('no transparency in computed colours', await page.$$eval('.room *', (els) => els.every((e) => !/rgba\([^)]*,\s*0?\.\d+\)/.test(getComputedStyle(e).backgroundColor + getComputedStyle(e).color + getComputedStyle(e).borderColor))))
check('no page errors', errors.length === 0)
```

- [ ] **Step 2: Run it and watch it fail** on the current CSS.
  Run: `node scripts/build-rooms-demo.mjs && node scripts/test-rooms-deck-browser.mjs`
  Expected: FAIL (overlap, objectFit or phone width, from the old stylesheet).
- [ ] **Step 3: Rewrite `room.css`.**
- [ ] **Step 4: Run it in all three engines and watch it pass.**
  Run: `for b in chromium firefox webkit; do BROWSER=$b node scripts/test-rooms-deck-browser.mjs || exit 1; done`
  Expected: 0 FAIL in each. If text overflows in an engine, raise the character-width constant in `grid.ts` (one value, applied to desktop and preview alike) instead of styling round it, and record a Ruling.
- [ ] **Step 5: Take screenshots** (deviceScaleFactor 2) of desktop page 1, a set page and the phone, into the scratchpad for the hand-off. Then run `node scripts/test-rooms-demo.mjs`. Expected: pass.
- [ ] **Step 6: Commit:** `git commit -m "Room decks: room.css and three-engine checks"`, then push and confirm Build check and Test rooms deck are green.

### Task 5: Files and review-ask mockup (a stop for Chris)

**Files:**
- Create: a private artifact mockup (not in the repo), and a two-line note under the spec's "Order of work" saying the mockup was sent.

The spec says the look of these two pieces gets a mockup round before it is built (§6, §8). Until Chris chooses, Task 2's interim plain pieces ship.

- [ ] **Step 1:** Build a throwaway page that uses only the trial's vocabulary (frame, strip, heading, text, 1px boxes, navy panel). Show the Files piece and the ask piece on a desktop page and on the phone, with two or three arrangements of each. Copy comes from the labels, and stand-ins are plainly stand-ins.
- [ ] **Step 2:** Publish it privately and give Chris the link. Building his choice is a follow-up, not part of this plan.

---

## Execution notes

- Order is strict: 1 → 2 → 3 → 4 → 5. Task 3 needs Task 2's markup; Task 4 needs the controller to wire taps.
- The trial file is the reference for every number not written here. When porting, keep its variable names where they help a reader compare the two.
- Stage 3 (the composer) consumes `compose`, `phoneOrder`, `render*` and `Layout`. Do not change their signatures without a Ruling.
