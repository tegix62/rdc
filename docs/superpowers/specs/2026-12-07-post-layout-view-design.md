# Post layout view: design

**Status:** built (2026-12-07, plan `docs/superpowers/plans/2026-12-07-post-layout-view.md`), all three stages, on branch `claude/kind-sagan-v7eu9n`. Approach A chosen by Chris ("Both" / "yes"); edits change the post's copy only ("We'll do 1"). He approved building straight through ("keep goin") instead of checking after each stage; his own check of the Layout tab on the trial Studio is still to come.

## Intent

Today a post on a layout is made in one direction: build a layout in Layouts, put it on a post (Make post draft, Use on post), write in the ordinary editor, and see the result on the preview site after a rebuild. Chris calls this "a long process of printing it, so to speak, and then kind of sort of getting it to match up". He wants the grid and the post to be edited fluidly and interchangeably: see the post's real material in its layout, drag that material between boxes, move and resize boxes, keep building the layout out, and have the post and the layout stay one thing.

## Goals

- A **Layout view** on a blog post, beside its form, showing the post's real text and pictures placed exactly as the page places them, updating as he types.
- In that view, **boxes** can be moved, resized, added and removed, as in the Layouts tool.
- In that view, **content** can be dragged to another box: a picture to another picture box, a paragraph to another text box. A dragged item is **pinned** there; everything else keeps flowing automatically around pins.
- Every change in the view is saved to the post's draft, like a change in the form.

## Non-goals

- The grid inside the text editor itself (approach C below).
- Typing in the grid. Text is written in the form. (Click a box to edit its text in place may come later.)
- Rebuilding the preview site on every change. The view is the live result; the preview site still updates on its rebuild.
- Phone layouts (a separate project, after this).
- Measuring text exactly in the view while the page estimates (see Constraints).

## Anti-goals (a failure even if it works)

- **The view and the page disagree.** If what he arranges in the view is not what the page shows, the view is worse than nothing. One placement function, used by both.
- **Typing gets slower or jumpier** in the form because the view is open.
- **Assets in the layout.** The layout field holds boxes, pins and ids only: no image references, no text. (The private-material rule: kept layouts are public placeholder documents.)
- **More UI than needed.** No subtext on controls, no settings panels. Square edges, 1px rules, no transparency, an opaque 1px edge for selection (see the Studio's existing look).
- **A side panel he did not ask for.** He removed the side Preview view in the Studio overhaul. The Layout view is a tab he opens; the form stays the default.

## Constraints (found in the project)

- Studio is Sanity 6. Documents open on their form alone (`structure.ts`, `defaultDocumentNode` returns `S.document()`); a second view is added per type with `S.view.component`. Studio lets a person split a document pane to see two views side by side; it is not split by default.
- Placement is pure code in `src/lib/layout/postFlow.ts` (`postCells`, `fitHeights`, `textRows`, `shareText`), already shared with Studio (the Layouts tool imports from `src/lib/layout/`). Box editing is pure code in `src/lib/layout/edit.ts` (`moveBox`, `resizeBox`, `resizeCorner`) with snapping to the lattice and the "text never overlaps text" rule.
- The page estimates text height (`textRows`); it does not measure. The view must use the same estimate, or the two disagree.
- The layout is stored on the post as `layoutSpec`, a JSON string (`serializeLayout` / `parseLayout`, which reject asset references). Boxes have no ids today.
- Pictures shown in the view come from the post's own image fields, through Studio's image URL builder. Nothing about them is written into the layout.
- Body items (paragraphs, pictures, embeds) each have a stable `_key`.

## Approaches considered

- **A. A Layout view on the post** (chosen). Write in the form; the grid beside it is live; drag and resize in the grid. Reuses the placement and box-editing code. Biggest of the three, and the only one that puts the grid next to the writing.
- **B. Load a post into the Layouts tool.** Less to build, but two screens, and writing happens elsewhere.
- **C. The grid inside the text editor.** Plausible in days for a version that arranges the editor's own paragraphs into the grid (paragraphs are never split across boxes, so cursor and selection follow reading order). Rejected for now: paragraphs would jump between boxes under the cursor as text grows, the layout would be drawn small inside a narrow editor, it depends on the editor's internal wrappers that change between Sanity versions, and the editor's own block dragging would compete with box dragging.

## The design

### Where it lives

- Every blog post gets two views: **Form** (default) and **Layout**.
- On a post with no layout, the Layout view shows one line: put a layout on this post from Layouts (Use on post). Nothing else.

### What it shows

- The post placed by `postCells` on its layout, at the article's proportions (52 units wide on the Post lattice, or the layout's own lattice), scaled to the pane's width.
- Text in each text box is the real text at the scaled size; pictures are the post's pictures; boxes use the page's fitted positions and heights (text boxes sized to their text, gaps at `GAP_SCALE`), so it reads as the page does.
- Pictures that do not fit and text pieces past the last text box are listed below the grid, as on the page.
- Other blocks that land in picture boxes (embeds, video, grid sections, media rows) show as a labelled box at the box's size, not drawn as on the page. Placement still agrees, because those boxes keep their drawn height. *(Builder's call, recorded.)*
- It follows the draft live (the document the form is editing).

### Editing boxes (stage 2)

- Click a box to select it (opaque 1px edge). Drag its middle to move, an edge or corner to resize, with the Layouts tool's snapping and Free toggle. What is dragged is the layout's drawn box; the view refits after each drop.
- Resizing a text box changes its share of text (sharing is by drawn area); its height on the page still follows its text.
- **+ Text**, **+ Picture**: add a box of that kind in free space, using the Layouts tool's add logic. **Delete** (key or button) removes the selected box.
- Each change writes `layoutSpec` on the draft.

### Moving content (stage 3)

- Drag a picture onto another picture box: it is pinned there. If that box already holds a picture, the two swap, and both are pinned, so what he sees is what stays. Other blocks in picture boxes (embeds, sections) drag and pin the same way. *(Builder's call, recorded.)*
- What drags as one piece of text: a paragraph; a heading together with the paragraph after it (dragging either moves both, so a box never ends on a heading); a whole list (a box never ends inside a list). This keeps the page's existing rules for where a box may end; a pin never breaks them. *(Builder's call, recorded.)*
- Drag a piece of text onto another text box: that box now **begins with** it. The writing order never changes: paragraphs before it fill the boxes before, paragraphs after it continue from there. (To change the order of the writing, reorder in the form.) A drag that would break the writing order (a later paragraph into an earlier box than an earlier pinned one) does not take; the paragraph goes back.
- Pins are stored in the layout as `pins: {itemKey: boxId}`. Boxes get a short `id` the first time something is pinned to them (older layouts have none). A pin whose item or box no longer exists is ignored. Next box lines (`/next`) still work and still mean "a box ends here" without naming a box.
- `postCells` honours pins: pinned pictures take their boxes first, the rest fill the remaining picture boxes in order; a pinned paragraph starts its box, and text is shared by area between pins.
- A pinned item shows a small mark in the view; dragging it back out of all boxes (onto the list below) removes the pin.

### Whose layout an edit changes

Chris, 2026-12-07 ("We'll do 1"): edits in the Layout view change **only the post's own copy** of the layout (`layoutSpec` on the post's draft). The kept layout in Layouts is never touched from a post. Running Use on post on a post whose layout has been edited in the view, or carries pins, asks before replacing it; replacing drops the pins.

### Stages

1. The live, read-only Layout view.
2. Editing boxes from it.
3. Moving content (pins).

Each stage is usable on its own and is checked with Chris before the next. Each ships to the trial Studio first.

## Testing

- Pins in `postCells`: pictures to pinned boxes and swaps, a paragraph starting its pinned box, writing order kept, stale pins ignored, no assets in the layout. In `scripts/test-layout-core.mjs`.
- The view: renders the post's content in the boxes the page uses (compare `postCells` output), writes `layoutSpec` on the draft only, never on the published post or the kept layout; Use on post asks before replacing an edited or pinned layout. In a browser test like `scripts/test-layouts-tool.mjs`.

## Left to the builder

- How the view is drawn and scaled, and its drag affordances, following the Layouts tool and the Studio's look.
- Where the pinned mark sits and what it looks like (1px, square, no transparency).
- How live updates are throttled so typing stays fast.
- Image sizes for thumbnails.

## As built (differences and builder's calls)

- The view is `studio/components/PostLayoutView.tsx`; pure helpers are in `studio/lib/postLayoutOps.ts`; `postCells` returns each cell's `index` (the box in the layout) and honours `pins`; `pinTakes` tells whether a pin took.
- While a box is dragged the view shows the boxes as the layout drew them (a wireframe), and returns to the post on drop. One write per drop; a drag that ends where it began writes nothing.
- A **Boxes | Content** toggle keeps box dragging and content dragging apart. Free, + Text, + Picture and Delete belong to Boxes.
- Drop targets are the boxes the page draws. A box with nothing in it is not drawn, so content cannot be pinned into an empty box from the view, and a picture dropped on a picture always swaps. Drawing empty boxes would break the match with the page; a later change can add it if it is missed.
- A drop is saved only if the page would honour it (`pinTakes`): a pin out of writing order, at a place a box may not begin (after a heading, inside a list), or against a Next box line is refused.
- Use on post asks (`window.confirm`) before replacing a layout whose boxes differ from the one being put there, or that holds pins.
