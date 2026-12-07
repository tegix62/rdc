# Blog Paragraph Composer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A small, preview-only script that sets blog post paragraphs ragged right with whole-paragraph line breaking and rule-based hyphenation, leaving the HTML and the browser's own setting as the fallback.

**Architecture:** Two pure modules (Knuth–Plass ragged-right breaking; hyphenation rules over Liang patterns) tested in Node, one DOM module that measures with canvas and locks breaks with no-break spaces and soft hyphens (tested in Chromium), and one Astro component that runs it after fonts load and on resize, included on blog posts only when `PUBLIC_IS_PREVIEW` is `"true"`.

**Tech Stack:** TypeScript in `src/lib/compose/`, Astro 7 component `<script>` (Vite-bundled), `hyphen` npm package (ISC, `hyphen/en-us`), esbuild + Node tests, Playwright (preinstalled) for the browser test.

**Spec:** `docs/superpowers/specs/2026-12-07-blog-paragraph-composer-design.md`

## Global Constraints

- Paragraphs only: `.blog-article .prose p`. No headings, lists, captions, blockquotes, or pages other than blog posts.
- Ragged right only. No justification, no letter-spacing or glyph scaling.
- Preview only: the component is rendered only when `import.meta.env.PUBLIC_IS_PREVIEW === 'true'`.
- Removable: one component file plus one include line in `src/pages/blog/[slug].astro`; the `src/lib/compose/` folder; one dependency.
- Size: the composer code (excluding patterns) about 250 lines total, under 5 KB gzipped once bundled.
- No CSS file changes. The only style written is `hyphens: manual` inline on a composed paragraph, removed on restore.
- Hyphenation: words of 6+ letters only; at least 3 letters before and 3 after the hyphen; no hyphen in a word that starts with a capital; no hyphen on the last line; at most 2 hyphenated lines in a row.
- No line may exceed the target width; target = measured content width × 0.985.
- Any paragraph whose result fails the guard is restored to its original text.
- Copy: no model identifiers anywhere in the repo.

## Review Focus

1. A paragraph with a link or emphasis spanning a chosen break: the link and emphasis must survive, text identical after restore.
2. A single word wider than the measure (a URL): no hang, no overflow beyond what the browser does today; paragraph left as is.
3. Fonts that never load or `document.fonts` missing: the script must not throw; text stays as the browser set it.
4. Resizing from desktop to phone width and back: recomposed from the original text each time, never from the previous composition (no compounding no-break spaces).
5. A paragraph inside a layout cell (`LayoutPost`): composed to the cell's width, not the article's.

---

### Task 1: Ragged-right line breaker (pure)

**Files:**
- Create: `src/lib/compose/breaks.ts`
- Test: `scripts/test-compose.mjs`

**Interfaces:**
- Produces:
  ```ts
  export interface Word { width: number; hyphens: {at: number; width: number; restWidth: number}[] }
  // A word is a run of text between spaces. `hyphens[i].at` is the character index inside the word;
  // `width` is the width of the part before it plus a hyphen; `restWidth` the width of the part after it.
  export interface BreakOptions { measure: number; space: number; hyphenCost?: number; doubleHyphenCost?: number; shortLastCost?: number }
  export interface Break { word: number; hyphen: number | null } // line ends after word `word` (or at hyphens[hyphen] inside it)
  export function chooseBreaks(words: Word[], o: BreakOptions): Break[] | null
  ```
  Returns the break after every line except the last, or `null` when no layout fits (a word wider than the measure).

- [ ] **Step 1: Write the failing tests** in `scripts/test-compose.mjs` (esbuild-bundle `src/lib/compose/*.ts` to a temp `.mjs` the way `scripts/test-body-runs.mjs` does; `check(name, ok, detail)` printing `ok`/`FAIL`, exit 1 on failure):
  - `fits on one line → []`: 3 words of width 10, space 2, measure 100 → `[]`.
  - `no line exceeds the measure`: 40 words of random widths 5–30 (seeded), measure 120 → every line's width (sum of widths + spaces, or the hyphen part) ≤ 120.
  - `whole-paragraph beats greedy`: a fixture where greedy filling leaves one very short line and the optimum leaves two even lines; assert the optimum's sum of squared shortfalls (last line excluded) is lower than greedy's.
  - `last line shortfall is free, but one short word alone is penalised`: a fixture whose cheapest layout without the penalty ends in a lone 4-wide word; with `shortLastCost` default it moves a word down.
  - `a third hyphenated line in a row is never chosen`: fixture where every line would prefer a hyphen; assert no three consecutive breaks have `hyphen !== null`.
  - `no hyphen on the last line`: breaks never put the last word's hyphen as the final break (the last line never ends hyphenated; also never splits the final word).
  - `too-wide word → null`: one word of width 200, measure 100 → `null`.

- [ ] **Step 2: Run** `node scripts/test-compose.mjs` — Expected: FAIL (module not found).

- [ ] **Step 3: Implement `chooseBreaks`.** Dynamic programming over break positions (each word end and each hyphen point): `cost(line) = shortfall²` with shortfall = `measure − lineWidth` (infinite if negative), plus `hyphenCost` (default `measure² × 0.02`) for a hyphenated line, plus `doubleHyphenCost` (default `measure² × 0.1`) when the previous line was also hyphenated, and forbidden for a third. The last line costs 0, plus `shortLastCost` (default `measure² × 0.25`) when it is one word narrower than `measure × 0.15`. State = (position, consecutive hyphens 0–2). Paragraphs are short (≤ a few hundred words), O(n²) is fine; cap the look-back at lines that fit.

- [ ] **Step 4: Run** `node scripts/test-compose.mjs` — Expected: all `ok`.

- [ ] **Step 5: Commit** `src/lib/compose/breaks.ts scripts/test-compose.mjs` — "Composer: ragged-right whole-paragraph line breaking".

### Task 2: Hyphenation rules (pure)

**Files:**
- Create: `src/lib/compose/hyphenRules.ts`
- Modify: `package.json`, `package-lock.json` (add `hyphen@^1.14.1` to dependencies)
- Test: `scripts/test-compose.mjs`

**Interfaces:**
- Produces: `export function hyphenPoints(word: string, patterns: (w: string) => string): number[]` — character indices where a hyphen may go, after the rules. `patterns` is `hyphenateSync` from `hyphen/en-us` (returns the word with U+00AD inserted), injected so tests can pass it in.
- Produces: `export const SHY = '­'`, `export const NBSP = ' '`.

- [ ] **Step 1: Failing tests:**
  - `typography → points only with 3 letters each side`: every returned index `i` satisfies `i ≥ 3` and `word.length − i ≥ 3`.
  - `short words are never hyphenated`: `'about'` → `[]` (5 letters).
  - `capitalised words are never hyphenated`: `'Typography'` → `[]`.
  - `punctuation around a word is ignored when counting`: `'(typography),'` gives the same letter positions as `'typography'`, offset by the leading `(`.
  - `a word that already holds a hyphen or a soft hyphen is left alone`: `'well-known'` → `[]`.

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Install** `npm install hyphen@^1.14.1` and implement: strip leading/trailing non-letters, apply the rules in Global Constraints, map the pattern's soft-hyphen positions back to indices in the original string.
- [ ] **Step 4: Run** — Expected: all `ok`.
- [ ] **Step 5: Commit** — "Composer: hyphenation rules over Liang patterns".

### Task 3: Compose a paragraph in the DOM

**Files:**
- Create: `src/lib/compose/paragraph.ts`
- Test: `scripts/test-compose-browser.mjs`

**Interfaces:**
- Consumes: `chooseBreaks`, `Word`, `hyphenPoints`, `SHY`, `NBSP`.
- Produces:
  ```ts
  export function composeParagraph(p: HTMLElement, patterns: (w: string) => string): boolean // true if composed, false if left as the browser set it
  export function restoreParagraph(p: HTMLElement): void // puts back the original text nodes' text and removes `hyphens`
  ```
  Original text is stored per text node (a `WeakMap<Text, string>`), set on first compose and always composed from, so recomposition never compounds.

- [ ] **Step 1: Failing browser test** `scripts/test-compose-browser.mjs`: bundle `paragraph.ts` with esbuild (IIFE exposing `window.compose`), open Chromium, `setContent` a page with Gothic A1 from `node_modules/@fontsource/gothic-a1` (as `test-layout-browser.mjs` loads fonts) and `.prose p` at `max-width: 62ch`, `font-size: 17px`, `line-height: 1.75`, holding a ~120-word paragraph with an `<a>` and an `<em>`. Checks:
  - `composes and keeps the text`: after `composeParagraph`, `p.textContent` with NBSP→space and SHY removed equals the original text.
  - `links and emphasis survive`: same count of `a` and `em`, same `href`.
  - `lines match the plan and none overflow`: line count from `Range.getClientRects()` equals breaks + 1; every line rect's right ≤ the paragraph's content right + 0.5.
  - `restore puts back the original`: after `restoreParagraph`, `innerHTML` equals the original `innerHTML` and `style.hyphens` is empty.
  - `recomposing at a new width starts from the original`: compose at 62ch, set width 300px, compose again → no line overflows and the text check still holds.
  - `a too-wide word leaves the paragraph alone`: a paragraph with a 120-character URL at 300px → returns `false`, `innerHTML` unchanged.

- [ ] **Step 2: Run** `node scripts/test-compose-browser.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement.** Measure with one shared `CanvasRenderingContext2D` set from `getComputedStyle(p)` (`font` shorthand from style, weight, size, family; `letterSpacing` where supported). Target = `p.clientWidth − padding` × 0.985. Words come from the concatenated text of the paragraph's text nodes, split on spaces; keep a map from concatenated index to (node, offset). Apply breaks by rewriting each text node: spaces inside a line → NBSP, chosen hyphen → insert SHY, set `p.style.hyphens = 'manual'`. Guard: count lines with a `Range` over the paragraph; if it differs from the plan or a line overflows, `restoreParagraph(p)` and return `false`. Never throw: wrap in try/catch and restore on error.
- [ ] **Step 4: Run** — Expected: all `ok`; run it 3 times to confirm it is stable.
- [ ] **Step 5: Commit** — "Composer: set a paragraph's breaks in place, with a guard".

### Task 4: The trial on blog posts

**Files:**
- Create: `src/components/ParagraphComposer.astro`
- Modify: `src/pages/blog/[slug].astro` (one import, one line before `</article>`)
- Create: `.github/workflows/test-compose.yml`
- Modify: `docs/superpowers/specs/2026-12-07-blog-paragraph-composer-design.md` (record anything ruled during build)

**Interfaces:**
- Consumes: `composeParagraph`, `restoreParagraph`, `hyphenateSync` from `hyphen/en-us`.

- [ ] **Step 1: Write the component.** A `<script>` that waits for `document.fonts?.ready` (skip the wait if missing), composes every `.blog-article .prose p`, and watches each paragraph's parent with a `ResizeObserver`; on a width change, debounce 150 ms, then `restoreParagraph` + `composeParagraph` for the paragraphs whose width changed. A header comment says what it is, that it is a preview-only trial, and how to remove it.
- [ ] **Step 2: Include it** in `[slug].astro` as `{IS_PREVIEW && <ParagraphComposer />}` with `const IS_PREVIEW = import.meta.env.PUBLIC_IS_PREVIEW === 'true'`.
- [ ] **Step 3: Verify gating.** Run `npx astro dev` with and without `PUBLIC_IS_PREVIEW=true` against a temporary check page under `src/pages/` that renders a fixture post body in `.blog-article .prose` (delete it afterwards). Expected: with the flag, paragraphs carry NBSPs and `hyphens: manual` after load; without it, the page HTML contains no composer script. If Astro still emits the script without the flag, record a ruling and gate inside the script instead.
- [ ] **Step 4: Size check.** `npx esbuild src/lib/compose/paragraph.ts --bundle --minify --format=esm --external:hyphen | gzip -c | wc -c`. Expected: under 5000.
- [ ] **Step 5: Before/after.** Screenshot the same three paragraphs (desktop and 390px) with and without the composer at deviceScaleFactor 2 for Chris.
- [ ] **Step 6: Workflow** `test-compose.yml`: on push to `src/lib/compose/**`, `src/components/ParagraphComposer.astro`, `scripts/test-compose*.mjs` and itself; `npm ci`, `node scripts/test-compose.mjs`, install Playwright and Chromium as `test-layout.yml` does, `node scripts/test-compose-browser.mjs`. Run `node scripts/test-workflows.mjs` — Expected: all `ok`.
- [ ] **Step 7: Run all** `test-compose`, `test-compose-browser`, `test-body-runs`, `test-layout-core` — Expected: all pass. **Commit** — "Composer: preview-only trial on blog posts".
