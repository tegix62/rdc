# Rebuild Stages: Chris's Own Site (Plan)

> **For Chris:** you write every file in the new repo. Claude teaches the
> concept before each stage and reviews what you wrote after. Steps use
> checkboxes. There is no agentic execution of this plan, and no Claude in the
> new repo (no `CLAUDE.md`, no `.claude/`, no co-author lines).

**Goal:** a new repo, written by Chris, that matches the live site (the 25-page
build at rumeaudesign.co) in look and behavior, small enough to hold in his head.

**Architecture:** Astro static site, content read from the existing Sanity
project (a copy of the dataset), portfolio layout done by small pure functions
tested on their own, deployed to a Cloudflare Pages project of his own, then
the domain repointed.

**Tech Stack:** Node 22, Astro, Sanity client (read-only), plain CSS, plain
JavaScript or TypeScript (his choice), Node's built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-04-rebuild-owned-site-design.md`

## Global Constraints

- Node `>=22.23.4` (what the old repo's Astro 7 requires; check `node -v`).
- Sanity project `8337vjtf`; experiments run on a copy dataset named `rebuild`, never `production`.
- Style: hard square edges, 1px boxes, no pills, compact spacing, few columns.
- Old URL prefixes keep working: `/case-studies/*` to `/work/*`, `/post/*` to `/blog/*` (carry the old `public/_redirects`).
- Logos are never cropped; photos may crop up to about a fifth (the gather's crop rule).
- Contact is a link to the Tally form, nothing else.
- Full scope (Chris, 2026-12-04): every page and behavior a visitor can reach today stays, including collage, video, merchfolio, up-close, the loupe, RSS, the Lands and Merch views. Out: only what no visitor reaches: parallax/`Panorama` (a dead idea), the internal style guide, the contact Function (Tally replaced it), and the test/audit/workflow machinery. Reduce the code, not the site.

## Review Focus

Failure modes the live site handles and a rebuild tends to forget. Each is pinned in the task that owns it.

1. A piece with a missing or zero aspect ratio must not produce NaN sizes (Stage 3).
2. A project with 0 or 1 pieces must still lay out, with no hole or crash (Stage 3).
3. Unpublished Sanity drafts must never render (Stage 2).
4. Old URLs (`/case-studies/...`, `/post/...`) must still land on the right page (Stage 2).
5. Phone width (390) must have no sideways scroll, and reduced-motion users get no animation (Stages 1 and 4).

## How tracing works (Chris will trace the old code, 2026-12-04)

Chris is a lapsed beginner and will use the old repo as a reference. To make
tracing teach, per file: (1) read one small file, never a 2,500-line one;
(2) write what each part does in your own words as comments; (3) close the
original and retype from your comments and memory; (4) compare, note what you
missed, and cut what the live site doesn't need. Skip the old code's history
(quoted feedback, fixes for fixes). Good first files: `src/lib/sanity.ts`,
`src/layouts/Layout.astro`, `src/scripts/portfolio/styles/rows.ts`. Honest
description of the result: rebuilt by hand from a reference, not written with
no reference.

## Pace check (replaces the hour estimates as the source of truth)

Chris aims for about a month at an hour a night or less. Measured 2026-12-04:
the old site is 11,478 lines of real code plus 4,694 of CSS (the rest of its
29,000 lines in `src/` are comments and blanks); Studio adds 5,046. After
Stage 0 and the first traced file, Chris records hours and lines for a week,
and the schedule is recomputed from his real pace, not from guesses.

## Two phases (Chris, 2026-12-04)

The pages, templates and blocks are light: what Webflow had. The weight is in
the portfolio behaviors added after Webflow. So:

- **Phase 1, Webflow parity (target: a week or two of nightly hours).**
  Stages 0, 1, 2, 2.5, and Phase 1 of Stage 5. Every page and both CMS
  templates, the seven case-study blocks, and a portfolio using Isotope's
  standard masonry and filters as its docs show. Deploys to Chris's preview
  URL only; the live site is untouched. The end of week one is the pace check.
- **Phase 2, the portfolio behaviors.** Stages 3, 4, the rest of Stage 5, then
  cutover (Stage 6). The gather, phone zones, Lands and Merch views, up-close,
  the loupe. About 3,700 of the old site's 11,478 code lines live here.

The primer (Stage 0.5) is just in time: a lesson when a step needs it, not a
stage to finish first.

## Suggested layout of the new repo (yours to change)

```
src/pages/        one file per route
src/components/   header, footer, tile, toolbar
src/layouts/      one Layout.astro
src/lib/          sanity.ts (client, queries), pure layout functions
src/styles/       a few CSS files, not twenty-one
tests/            node:test files for the pure functions
reference/        screenshots of the live site (Stage 1)
```

---

## Stage 0: Setup (Phase 1)

**Lesson first:** terminal basics, what git commits are, what Astro does (files in, static pages out).

- [ ] Create a private GitHub repo in your own account. Set `git config user.name` / `user.email` to yours.
- [ ] Scaffold with `npm create astro@latest` using the empty template. Commit it as your first commit.
- [ ] `npm run dev`; change the text on the index page; see it change.
- [ ] Create a Cloudflare Pages project from the repo (build `npm run build`, output `dist`). It gets its own `*.pages.dev` URL. Do not touch the existing `rumeau-design-co` project or the domain.
- **Check:** the preview URL shows your page. `git log` shows only your name and no trailers.

## Stage 0.5: JavaScript primer (just in time, as steps need it)

**Lesson first:** none; this stage is the lessons. Variables, functions,
arrays and objects, loops, `if`, array methods (`map`, `filter`, `sort`), then
the DOM (select, change, listen for a click). Small exercises in a scratch
folder, not in the repo. Claude sets them and reviews your answers.

- **Check:** you can write, without looking, a function that takes a list of
  `{id, aspect}` objects and returns them sorted by aspect, and a page where
  clicking a box toggles a class.

## Stage 1: Static shell and the visual contract (Phase 1)

**Lesson first:** HTML structure, CSS (you know it from Webflow; this is the same thing written by hand), Astro components and layouts.

- [ ] Reference first: write a small Playwright script (about 30 lines) that photographs each live page at 1440, 768 and 390 into `reference/`. Review it with Claude.
- [ ] `src/layouts/Layout.astro`: head tags, header with nav, footer with the Tally link.
- [ ] `src/styles/global.css`: fonts (Inter Tight and Gothic A1, Latin `.woff2` only), colors, spacing taken from the live CSS by inspecting, not copying files.
- [ ] Pages: `/about`, `/privacy-policy`, `/404`.
- **Check:** your screenshots of those pages at three widths sit next to `reference/` and you can name each difference. No sideways scroll at 390.
- **Cut check:** what on these pages would nobody miss?

## Stage 2: Content from Sanity (Phase 1)

**Lesson first:** what a CMS is, GROQ queries, Portable Text.

- [ ] Copy `production` to a dataset named `rebuild` (Sanity CLI; Claude walks through the one-time login).
- [ ] `src/lib/sanity.ts`: a read-only client, published content only (no drafts perspective, no token on the site).
- [ ] Routes `/blog`, `/blog/[slug]`, `/work/[slug]`; render Portable Text yourself. One template per route serves every post and case study.
- [ ] The seven case-study blocks, one renderer each (old: `src/components/Sections.astro`): stat callout, text, achievements, video hero, media row (the heaviest: layouts and cell shapes), aesthetic range, grid. Check: all 6 case studies render with every block they use.
- [ ] Redirects for the old URL prefixes.
- **Check:** the set of slugs equals the live site's (compare a list); a draft created in Studio does not appear after a build; `/post/<slug>` and `/case-studies/<slug>` redirect.
- **Cut check:** which fields of the old schema does the site never read?

## Stage 2.5: Portfolio with Isotope, as documented (Phase 1)

- [ ] `/portfolio`: tiles from Sanity in Isotope's masonry layout with filter buttons, following Isotope's own docs (the old repo vendors 3.0.6 in `public/vendor/`). Opening a piece links to its page; no gather yet.
- [ ] `/` homepage with its work section.
- **Check:** every tile on the live portfolio is present; each filter shows the same tiles as live.

## Stage 3: The layout functions, on a test page (Phase 2)

**Lesson first:** pure functions, `node:test`, arrays and sorting. Then the rules below in plain words, which you restate before coding.

Each task: write the rule in your own words in a comment, write the test, watch it fail, write the function, watch it pass, commit.

**3a. Rows that fill a side.** `fillRows(pieces, space) -> placements`
- Input: pieces with `{id, aspect, kind}` (`kind` is `'photo'`, `'mark'` or `'clear'`) and `space = {x, y, w, h}`. Output: one `{id, x, y, w, h, fit}` per piece, `fit` being `'cover'` or `'contain'`.
- Rule: try every split into at most six rows, stretch each row to `space.w`, make the rows' heights total `space.h`, let each box bend within limits (marks contain, never cropped; photos cover, up to about a fifth), keep the split that bends least.
- Tests (names): `every piece is placed once`, `placements stay inside the space`, `rows are as wide as the space`, `marks are never cropped`, `no placements overlap`.
- Review Focus tests: `a missing or zero aspect does not produce NaN`; `one piece fills the space`; `zero pieces returns an empty list`.
- **Check:** all pass; a test page draws coloured rectangles for 3, 12 and 40 fake pieces.

**3b. Phone zones.** `phoneZones(pieces, width) -> placements`: a lead, then work, then marks together, about half a screen tall. Tests: `lead is tallest`, `marks sit together`, `no horizontal overflow at 390`.

**3c. Rings.** `ringsOf(opened, project) -> {lead, ring1, rest}`: the opened piece, its own shots, the rest of the project. Tests: `the opened piece is always lead`; `ring 1 holds only the opened piece's own shots`.

**3d. The Lands view and the Merch view.** Before coding, write in plain words what each does on the live site (noise-sized pieces, grouped projects, loose pieces filling holes, an opened set rebuilt around the piece; the shirt biggest with its shots around it). Port all of it, as the simplest code that matches the screenshots. The old `world.ts` is 1,359 lines of code for this; the aim is far fewer.

## Stage 4: The portfolio behaviors (Phase 2)

**Lesson first:** the DOM, events, state in plain JavaScript, absolute positioning and CSS transitions.

- [ ] `/portfolio`: tiles from Sanity, laid by your functions; filters; open a piece and the gather rebuilds around it.
- [ ] My call to check: absolute positioning with a CSS transition replaces Isotope. Isotope is only needed if your own version cannot animate filters acceptably.
- [ ] `prefers-reduced-motion`: no animation.
- **Check:** opening the same piece twice gives the same layout (the old repo had a bug there); 390 width has no sideways scroll; filters show the right counts.

## Stage 5: Remaining pages, media and finish

- [ ] Phase 1: `/merchfolio` (reuses the portfolio tile), `/collage`, `/video`, RSS, sitemap, robots.
- [ ] Phase 2: `/portfolio/up-close`, the loupe, the service worker.
- [ ] Images: Sanity image URLs with width parameters; alt text from the fields; decide whether R2 is still needed.
- [ ] Video embeds; meta tags, sitemap, robots.
- [ ] One build check script (page count, no `PUBLIC_IS_PREVIEW`-style leftovers, no drafts).
- **Check:** page count and routes match the live site; Lighthouse is not worse than the live site on the homepage.

## Stage 6: Cutover (end of Phase 2)

- [ ] Side-by-side check of every page at three widths against `reference/`.
- [ ] In Cloudflare, repoint `rumeaudesign.co` to the new Pages project; leave the old project untouched.
- **Check:** the live domain serves the new build; rollback is repointing it back.

## Stage 7 (optional): Studio schema in your own words

Rewrite the Studio schema and screens. Until then the existing Studio is not Chris's code.

---

## Self-review (done)

- Spec coverage: scope, no-Claude rule, visual contract, algorithms, parallax out, Tally, cutover, time, cut checks: each has a place above.
- Type consistency: `pieces`, `space`, `placements`, `fit` mean the same in 3a to 3c.
- Proportion: stages carry specs and checks, not code.
