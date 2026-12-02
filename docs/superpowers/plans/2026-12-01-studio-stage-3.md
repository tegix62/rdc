# Studio Stage 3 (Pieces Gallery) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Chris chose native execution) or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Pieces (Grid Items) browse as a thumbnail wall with category filters, search and a List view, and a new piece starts from its picture.

**Architecture:** The Structure "Pieces" item opens a custom component pane (`S.component(PiecesPane).child(id => S.document())`), so clicking a tile opens that piece's form beside the gallery through Sanity's own `ChildLink`. The decisions are pure functions in `studio/lib/pieces.ts`, tested in Node: which pieces match a filter and a search, which addresses are duplicated, and a title and address from a filename. The drawing is a presentational component, `PiecesView`, which renders from props and is tested with real React to static HTML (like `test-row-miniature.mjs`). The pane wraps it with data and actions:
- fetch with the drafts perspective
- refetch when pieces change
- upload and create on "+ New piece" or a drop

**Spec:** `docs/superpowers/specs/2026-12-01-studio-overhaul-design.md` (stage 3, section 4 of the mockups, "Phone and desktop feel").

## Global Constraints

- All stage 1 and 2 constraints hold:
  - no field renamed or removed
  - tsc ≤25
  - house look: square corners, opaque 1px selection, ≥40px on `pointer: coarse`
  - verify-studio-deploy strings kept
  - every browser test gets blank pictures
- The Pieces filter stays `_type == "caseStudy" && pageType != "Case Study" && !(category == "Sketch")`, same as today.
- Code writes documents only when Chris acts: "+ New piece" or dropping files creates a **draft** piece with `pageType: 'Grid Item'`, the picture in `mainImage`, and a title and address from the filename. Nothing is published by code.
- Never schedule or re-enable anything that downloads pictures (see `scripts/test-workflows-no-pictures.mjs`).
- Trial Studio first; live only by PR when Chris says so.

## Review Focus

1. **A draft and a published copy of the same piece** must show once, as the draft. Pinned in Task 1 (`mergeDrafts`).
2. **Search across title, brand and asset type** ignores case and accents, and an empty search shows everything. Pinned in Task 1.
3. **Duplicate addresses**, such as the two `dumpstat-dark-dominion-hoodie` pieces, are flagged on both tiles. A piece with no address isn't flagged. Pinned in Task 1.
4. **A filename** like `Dark_Dominion-hoodie BACK (2).webp` becomes "Dark Dominion hoodie back" and `dark-dominion-hoodie-back`. Pinned in Task 1.
5. **A piece with no picture** shows a labelled placeholder, never a broken image. Pinned in Task 2.

---

### Task 1: Piece rules (pure)

**Files:** create `studio/lib/pieces.ts`. Modify `scripts/test-studio-lib.mjs`.

**Produces:**
- `type Piece = {_id: string; title?: string; slug?: string; category?: string; assetType?: string; brand?: string; image?: any}`
- `mergeDrafts(rows: Piece[]): Piece[]`: one per base id, the draft wins, sorted by title A–Z.
- `matchPieces(pieces: Piece[], {category, query}: {category?: string; query?: string}): Piece[]`
- `duplicateSlugs(pieces: Piece[]): Set<string>`
- `titleFromFilename(name: string): string`
- `slugify(text: string): string`
- `CATEGORY_CHIPS = ['Brand Identity', 'Merch & Apparel', 'Typography', 'Illustration', 'Photography']`

- [ ] **Step 1:** Write failing tests for Review Focus 1–4. Include:
  - `mergeDrafts` on `[{_id:'a',title:'Old'},{_id:'drafts.a',title:'New'}]` gives one `New` with `_id` `a`
  - category plus query combine
  - accents fold (`Café` matches `cafe`)
  - `slugify('Hug a Mug — Cup!')` is `'hug-a-mug-cup'`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `studio: piece rules - drafts, search, duplicate addresses, titles from filenames`.

### Task 2: The gallery view (presentational)

**Files:** create `studio/components/pieces/PiecesView.tsx`. Create `scripts/test-pieces-view.mjs` (SSR, the `test-row-miniature.mjs` pattern), and add it to deploy-studio next to the miniature test.

**Produces:** `PiecesView(props: {pieces: Piece[]; view: 'gallery' | 'list'; category?: string; query: string; dupes: Set<string>; projectId: string; dataset: string; renderLink: (piece, children) => ReactNode; onView, onCategory, onQuery, onNew, onFiles})`

- [ ] **Step 1:** Write failing SSR tests:
  - the gallery renders one tile per piece, with the picture URL built from its reference
  - a piece with no picture gets a labelled placeholder
  - the duplicate flag reads "Same address as another piece"
  - List view renders rows with a 28px thumbnail, the title, and category · asset type
  - the category chips read All + `CATEGORY_CHIPS`, with the selected one `aria-pressed`
  - the search box has a label
  - "+ New piece" is present
  - an empty result says "No pieces match"
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement:
  - gallery is `repeat(auto-fill, minmax(112px, 1fr))` on a mouse and 3 across under 600px
  - square tiles, `object-fit: contain`
  - caption is the title plus a small asset type
  - list rows are 40px tall on touch
  - square corners, and selection by an opaque 1px edge (from `StudioLook`)
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `studio: pieces gallery and list view`.

### Task 3: The pane, wired into Structure

**Files:** create `studio/components/pieces/PiecesPane.tsx`. Modify `studio/structure.ts`.

**Consumes:** Task 1 rules, Task 2 view.

- [ ] **Step 1:** Implement `PiecesPane`:
  - **Data:** `useClient({apiVersion: '2024-01-01'}).withConfig({perspective: 'drafts'})` fetches `*[_type == "caseStudy" && pageType != "Case Study" && !(category == "Sketch")]{_id, title, "slug": slug.current, category, assetType, "brand": parentBrand->title, "image": coalesce(mainImage, thumbnail)}`, then runs `mergeDrafts`.
  - **Refresh:** `client.listen` on the same filter refetches, debounced 500ms.
  - **View setting:** remembered in `localStorage` (`rdc.pieces.view`), wrapped in try/catch.
  - **Links:** `renderLink` uses `usePaneRouter().ChildLink` with `childId` set to the published id.
  - **New piece and drops:** "+ New piece" opens a file picker (`accept="image/*"`, multiple), and dropping files on the pane does the same. For each file:
    - upload the image asset
    - `client.create({_id: 'drafts.' + uuid, _type: 'caseStudy', pageType: 'Grid Item', title, slug: {_type: 'slug', current: slugify(title)}, mainImage: {_type: 'image', asset: {_type: 'reference', _ref}}})`
    - then open the first new piece
    - one at a time, with a small status line ("Adding 2 of 3…")
- [ ] **Step 2:** In `structure.ts`, the Pieces item's child becomes `S.component(PiecesPane).id('pieces-gallery').title('Pieces').child((id) => S.document().documentId(id).schemaType('caseStudy'))`. Keep the template menu item "New piece" via `.menuItems` if supported. Otherwise "+ New piece" in the view covers it.
- [ ] **Step 3:** Run `sanity build` and the tests. tsc ≤25.
- [ ] **Step 4:** Commit and push (trial deploy): `studio: Pieces opens as a gallery`.

### Task 4: Docs, review, trial, PR

- [ ] **Step 1:** Add a short Pieces section to EDITING.md.
- [ ] **Step 2:** Run the full test suite and both builds.
- [ ] **Step 3:** Run a whole-branch review (fresh reviewer). Fix Critical and Important findings, each test-first.
- [ ] **Step 4:** Give Chris the trial checklist (phone and desktop):
  1. find a piece by searching a brand
  2. switch category
  3. switch to List and back
  4. open a piece from a tile
  5. "+ New piece" from a picture
  6. drop two pictures
  7. see the duplicate flag on the Dark Dominion hoodie
- [ ] **Step 5:** When Chris says so, open the PR.
