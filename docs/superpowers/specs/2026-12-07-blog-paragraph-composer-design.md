# Blog paragraph composer: design

**Status:** approved by Chris (2026-12-07): "let's give it a shot". Short design, small project.

## Intent

Chris wants blog posts set with the care that InDesign's paragraph composer gives, without a gimmick, without hurting SEO, and without changing how he writes in Studio. It is automatic: no button, no per-post setting. It ships as a **preview-only trial** and goes live only if Chris compares real posts side by side and finds it better than what the browser does now.

## Goals

- Ragged right, with a better rag: line breaks chosen for the whole paragraph at once, not line by line.
- Hyphenation by rule, used only where it improves the rag.
- The page's HTML, copy, find-in-page, screen readers and search engines all see the same text as today.
- With the script off, failed or not yet run, the post looks exactly as it does now.

## Non-goals

- Justification. Ragged right is the default; a "Justified" paragraph style in the editor can come later if Chris asks for it.
- Letter-spacing or glyph scaling ranges.
- Headings (they already use `text-wrap: balance`, and the optical margin trial), captions, lists and blockquotes. Paragraphs only, for now.
- Anything outside blog posts.

## Anti-goals (a failure even if it works)

- Text that visibly jumps after it is on screen.
- Lines that overflow their box or wrap differently from what was composed.
- Any change to the stored post or to Studio.
- Chris: "the failure is if this is bulky extra code that fucks everything up and I'm somehow getting in the way of simple type presentation." So:
  - one self-contained script and one include line, removable by deleting both;
  - the composer itself stays small, about 250 lines and under 5 KB compressed, excluding the hyphenation patterns;
  - no CSS changes to how prose is styled; the only style it sets is `hyphens: manual` on paragraphs it has composed;
  - anything it cannot do cleanly leaves the browser's own setting in place.

## Approaches considered

1. **Compose in the browser** (picked). After fonts load, measure each paragraph with the real font at its real width, choose breaks for the whole paragraph, lock them in, and redo the work when the width changes. Correct at any width and zoom.
2. **Compose at build time** for the desktop measure. No script, no settling, but only right at exactly one width and with exactly the right font; zoom, a font fallback or a slightly different width breaks it. Rejected as unreliable.
3. **CSS only**, which is today: `text-wrap: pretty`, `hyphens: auto`. Browsers differ in how much of a paragraph they consider, and none take rules. This is the baseline the trial is judged against.

## The design

- **Where:** `.blog-article .prose p`, including paragraphs inside a post's layout cells. All widths, phones included.
- **When:** after `document.fonts.ready`; again, debounced, when a paragraph's width changes (a `ResizeObserver` on the prose containers).
- **Measuring:** a canvas context set to the paragraph's computed font (family, size, weight, style) and letter-spacing. To allow for what canvas does not see (ligatures, oldstyle figures), lines are composed to a target a little under the measured width.
- **Composer:** Knuth–Plass over the paragraph's words and hyphenation points, for ragged right.
  - A line's cost is the square of its shortfall from the measure; no line may exceed the measure.
  - The last line costs nothing for its shortfall, but a last line of a single short word is penalised.
  - Hyphens cost extra; two hyphenated lines in a row cost more; a third is not allowed.
- **Hyphenation rules** (Liang patterns, US English, from the `hyphen` package, ISC):
  - only words of 6 or more letters;
  - at least 3 letters before the hyphen and 3 after it;
  - no hyphen in a capitalised word;
  - no hyphen on the last line;
  - at most 2 hyphenated lines in a row.
- **Locking the breaks without changing the structure:**
  - inside a line, spaces become no-break spaces;
  - at a chosen hyphen, a soft hyphen goes in;
  - spaces at chosen breaks stay ordinary;
  - the paragraph gets `hyphens: manual`.
  - Text nodes are edited in place, so links and emphasis are untouched. The original text is kept, to restore it before recomposing.
- **Guard:** after setting a paragraph, check that its line count matches the plan and that nothing overflows. If either fails, restore that paragraph to its original text.
- **Trial switch:** the script is included only when `PUBLIC_IS_PREVIEW` is `"true"`, the same way the optical margin trial is gated. The live site does not load it.
- **Settling:** the work is done before a paragraph fades in where possible. Posts already reveal `.prose` on scroll, which hides most of it. Anything already on screen is set once, after fonts load.

## Left to the builder

- Exact penalty values and the safety margin under the measured width. Tune them on real posts and show Chris before and after.
- Whether a paragraph that is not visible yet is composed lazily or all at once.
- How the before/after comparison is shown to Chris, for example a screenshot pair of the same paragraphs.

## Costs

About 22 KB of compressed patterns plus a few KB of script, on the preview site only during the trial. The work reruns on resize.

## Changed during the build (2026-12-07)

- **Measuring is done on the page, not with a canvas.** On a page where the web font had not loaded, the canvas and the page picked different fallback fonts (a line measured 383px on the canvas and drew at 503px). Each word is now measured where it stands with a Range over the live text, which also captures kerning, ligatures and italics exactly.
- **The safety margin is 1px, not 1.5%.** With measurements taken as drawn, the 1.5% margin only stopped the composer from using the full width the browser itself uses, which made its rag worse than the browser's. The guard still restores any paragraph that does not set as planned.
- **Result on the test paragraph:** the composed rag scores about a third better than the browser's with Gothic A1 (14327 against 21113, sum of squared shortfalls) and about an eighth better with the font missing. The visible difference is subtle: it evens out the deepest notch in the rag and avoids stranding a short word at a line end.
- **After the review (2026-12-07):**
  - The browser's own break points inside words (after a hyphen or en dash, around an em dash, at the zero-width spaces in the preview's click-to-edit markers) are free breaks for the breaker. A line never ends with room for the next word's first piece, so the browser cannot pull it up. Breaks at markers cost the most, because a line starting there usually starts with punctuation.
  - The guard checks that every planned line starts a new drawn line, not only that the count matches.
  - Paragraphs holding a line break (Shift+Enter) or an image are left alone.
  - While the width changes, paragraphs go back to the browser's setting at once and are set again 150ms after it settles, so nothing spills past the column.
  - The page logic lives in `src/lib/compose/run.ts` so it can be tested. The component is now a few lines.

## Narrow columns (2026-12-07)

On a phone the column holds 6 or 7 words, so one short word leaves a visible gap at the right (30 to 50px on Chris's phone). At 40rem or narrower, `composeParagraph` is run with `tight`:

- hyphens in words of 5 letters (2 before the hyphen, 3 after) and a cheaper hyphen (0.01 of measure squared, not 0.02);
- a small change to letter-spacing (-0.01, 0, +0.01em) and to word spacing (-8%, -4%, 0, +4%, +8% of a space), chosen per paragraph and the same on every line, so it reads as even. Each combination is planned (`planBreaks` gives the cost) and the smoothest rag wins; the plain setting stays unless another is at least 3% better;
- no per-line word spacing: it would mean wrapping each line in its own element, which goes against the no-bulk rule. At this size ±3% of a space moves a line by under a pixel, so it would also have done almost nothing.

Test result (240 to 360px wide, three paragraphs): total rag 335166 against 585703 for the plain setting, 55 of 60 better, 2 slightly worse (the price of a hyphen), none over 15% worse. Desktop is unchanged.
