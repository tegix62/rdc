# Rebuild the site as one Chris writes and owns — design

Status: DRAFT, awaiting Chris's approval. Nothing is built until he approves.
Size: a project (several stages, weeks of part-time work).

## Intent and why

Chris wants to (1) fix and change his site without Claude, (2) truthfully say
he built it, and (3) learn the code. The current site (`tegix62/rdc`) was
ported from his Webflow designs and then largely written by AI sessions: about
60,000 lines in 176 files under `src/` and `studio/`, plus 25,000 lines of
tests, audits and workflows. The visitor-facing build is already lean
(measured 2026-12-04: 11 MB, 25 pages, 134 KB JS, one 286 KB CSS file), so the
case for a rebuild is ownership and understanding, not performance.

## Goals

- A new repo whose code Chris typed, understood, and committed under his name.
- A site small enough to hold in his head. Target (an estimate, to be measured
  at each stage): 5,000 to 8,000 lines of site code, Studio schema included.
- Every stage ends with something that runs and deploys to a preview.
- Claude teaches and reviews; Chris writes.

## Non-goals

- Pixel parity with every feature of the current site.
- Rebuilding the audit and test machinery on day one.
- Performance work beyond what hand-written, small code gives for free.

## Anti-goals (a failure even if the site works)

- Claude writes the repo's files and Chris pastes them. That breaks goal 2.
- A repo Chris cannot explain file by file.
- Touching live production content or the live domain before cutover.

## Constraints

- Keep what is data or accounts, not code: Sanity project `8337vjtf`, the
  images in R2 (`rdc-images`), Cloudflare, the domain, the Webflow designs.
- Chris's taste (from his saved notes): hard square edges, 1px boxes, compact
  spacing, no pills, few columns and little padding.
- The current repo stays untouched as the reference and the live site.

## Approaches considered

| | What | Why not / why |
|---|---|---|
| A | Learn this repo, change it in place | Fast to fix things, but the code stays AI-written; fails goal 2 |
| B | Replace module by module inside this repo | Old and new code mix for months; authorship stays muddy |
| **C** | **Fresh repo, rebuilt in stages, this site as reference** | **Chosen by Chris 2026-12-04. Only one that meets all three goals** |

## How the teaching works (my calls, Chris can change them)

- Each stage starts with a short lesson on the concepts, then a spec of what to
  build and checks that tell Chris when it works. Chris writes the code.
- Help comes in steps: a hint first, then a small example snippet, never the
  finished file. Claude reviews Chris's code in his repo and explains problems
  instead of silently fixing them.
- Claude does not commit to the new repo. Chris's commits are the record.
- To review, Claude needs read access to the new repo (attach it to the session).

## Stages

0. **Setup (Chris does it, with guidance).** Create the GitHub repo, install
   Node 22, scaffold Astro, first commit, a Cloudflare Pages project of his own
   for previews. Learn: terminal, git, what Astro is.
1. **Static shell.** Layout, nav, footer, global CSS (from Webflow or fresh),
   About and Privacy pages. Learn: HTML, CSS, Astro components.
2. **Content from Sanity.** Read-only at first. Copy the dataset to a separate
   one (e.g. `rebuild`) so experiments never touch production. Render the blog
   and case studies. Write the schema by hand, minimal. Learn: GROQ, schemas.
3. **Portfolio grid.** Plain CSS Grid, filters, and the opened-piece view.
   Learn: CSS Grid, JavaScript, state. Isotope only if CSS Grid falls short.
4. **Media.** Images through Sanity or R2, video embeds, the loupe if wanted.
5. **Finish.** Meta tags, sitemap, RSS, Latin `.woff2` fonts only, one build check.
6. **Contact.** A link to the Tally form, as the live site does. No stage of
   its own: no function, database or email service to rebuild.
7. **Cutover.** The domain is live on the current Cloudflare Pages project, so
   this is a repoint, not a migration from Webflow. Do it only when the new
   site passes a side-by-side check against the live one; keep the old project
   for rollback.

Full scope (Chris, 2026-12-04): everything a visitor can reach stays. Out: parallax, the
internal style guide, the contact Function, and the test/workflow machinery.

## Decisions added 2026-12-04 (after the first draft)

- **No Claude in the new repo.** No `CLAUDE.md`, no `.claude/`, no co-author
  lines, no commits from Claude. Review happens by pasting files or diffs into
  chat, or by attaching the repo read-only (Chris's choice, per review).
- **Scope: port the portfolio's behaviors, rethink the code.** The gather's
  core rule is small (try every split into up to six rows, scale to the side,
  bend boxes within limits, keep the one that bends least: about 190 lines in
  the old `styles/rows.ts`). `world.ts` (1,961 lines, the Lands view) is layered
  fixes from many rounds of feedback and is the likely over-engineering.
  Method: write each rule in plain words first (the old header comments are
  the spec), then code the simplest version that obeys them. Pure functions
  (numbers in, placements out), built first on a test page with fake rectangles.
- **Visual contract.** Stage 1 produces reference screenshots of every page at
  three widths (portfolio built with a fixed `GRID_SEED`). Static pages should
  match closely; the portfolio matches in behavior, not pixel for pixel.
- **Measured, not guessed (2026-12-04):** the old CSS is 293 KB and only 18% of
  it applied across 25 pages at two widths (a lower bound: no hover or opened
  states). Fonts ship twice (`.woff` and `.woff2`, about 6.5 MB). Hand-written
  CSS should come out much smaller.
- **Time (an estimate, not a promise):** roughly 100 to 190 hours for a smaller
  first version, plus the algorithms. About 12 hours a week gives weeks 1 to 4
  for stages 0 to 2 and weeks 5 to 12 for the rest; 25 or more a week gives
  about six weeks. Chris to say how many hours a week he has.
- **A cut check at the start of each stage:** what does the live site do here
  that nobody would miss?
- **Studio:** the current Studio keeps running as is; rewriting its schema is
  an optional last stage. Until then, the Studio (about 7,500 lines) is not
  Chris's own code.

## Answered by Chris (2026-12-04)

- The domain is already off Webflow and serves from Cloudflare Pages
  (`SITE-BRIEF.md` is stale on this). Stage 7 is a repoint.
- Contact is just Tally. `functions/`, `db/` and the Resend setup are not part
  of the rebuild.
- The visual source is the live website itself. My call: at stage 1, Chris
  saves screenshots of each page at three widths as the reference to match.

## Open questions

- Which pages are in scope for the first cutover? The plan's Global
  Constraints list what is out (collage, video, merch, up-close, style guide,
  RSS, loupe). Chris to confirm. Parallax is out: `/parallax-demo` is only a
  folder of four placeholder SVGs for a `Panorama` demo on the internal
  `/style-guide`, not a page (corrected 2026-12-04).

## Left to the builder (Chris)

Folder structure, CSS approach, naming, and the order inside each stage.
