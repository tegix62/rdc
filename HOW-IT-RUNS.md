# How this site runs

One page for the day something goes wrong, or the site changes hands. Every
fact here was read from the repository's own files; where a detail lives
outside it (a dashboard, a secret's value), this says so.

## The pieces

| Piece | What it does | Where it lives |
|---|---|---|
| **The site** | A static site made by Astro. It is built, not served live. | This repo (`src/`) |
| **Content** | Case studies, posts, pages, site settings, pictures | Sanity, project `8337vjtf`, dataset `production` |
| **The editor** | Sanity Studio, the screen Chris writes in | This repo (`studio/`), hosted at `rumeau-design-co.sanity.studio` |
| **Hosting** | Cloudflare Pages, project `rumeau-design-co`; the real domain is `rumeaudesign.co` | Cloudflare dashboard |
| **Pictures** | Copied from Sanity into a Cloudflare R2 bucket, `rdc-images`, served from `img.rumeaudesign.co` | Cloudflare dashboard, R2 |
| **Licensed fonts** | Font files that cannot be public; read from the same R2 bucket at build time and served from the site itself | R2 bucket `rdc-images` (see `scripts/fetch-fonts.mjs`) |
| **Forms** | The contact form posts to a Cloudflare Function, stores the enquiry in a D1 database, and emails Chris through Resend. Turnstile blocks bots. | `functions/api/`, `db/schema.sql`, `docs/contact-form-setup.md` |
| **Automation** | GitHub Actions builds, tests and deploys | `.github/workflows/` |

## The portfolio gather

What happens on `/portfolio` when a piece is opened: its project's other
pieces gather around it. Design: `docs/superpowers/specs/2026-12-02-gather-styles-design.md`.

| Part | Job | Where |
|---|---|---|
| **Who** | Which pieces are in the set; the opened piece's own shots marked as ring 1 (`data-ring`) | `gather()` in `src/pages/portfolio.astro` |
| **Styles** | Pure functions from plain numbers to placements, one per view: desktop rows that reach every edge, the phone's zones | `src/scripts/portfolio/styles/` |
| **Scorecard** | One judge for any layout; a style is laid only when it beats today's planners | `src/scripts/portfolio/score.ts` |
| **Grid** | Seats the winner in Isotope's masonry | `src/scripts/portfolio/rows.ts` |

Boxes may bend to fill: photos crop up to about a fifth, logos and
transparent mockups sit whole with air around them, never cropped. The
"Sub-brand" field on a piece in Studio keeps an offshoot brand's marks
together; a piece's own Credits, when it has them, replace its project's
under it.

**The gate.** `scripts/audit-gather.mjs` opens up to six pieces of every
project at three sizes and records the scorecard for each opening. The
grid's deal is random on every build, so compare two builds only when both
were built with the same `GRID_SEED` (an environment variable read by
`portfolio.astro`; unset on deploys, so the site stays random): build `main`
and the change with `GRID_SEED=7`, serve both, run the audit on each with
`--record` and `AUDIT_BASELINE=<file>`, then compare. The workflow
`audit-gather.yml` is manual-only until it does this itself. Run with the
test-images guard in `NODE_OPTIONS`, as the workflows do. The scorecard's
side measure suits desktop; the phone's zones need a measure of their own.

**The Gather block.** The page builder's "Gather" block puts the same
gather on any page: Chris picks pieces, optionally opens with the first, and
visitors click to re-gather. Its layout is `src/lib/gather.ts`
(`gatherLayout(pieces, {width, phone, pad, viewportH, anchor, side})`), pure
and page-independent, so the layout editor can fill a box with it the same
way. Rows beside the opened piece always reach the edge: a short row is
widened (marks take air, photos crop up to 30%), and a set too small to
fill the side lets the opened piece grow from 45% to at most 60% of the
width. A clicked piece opens on the side it was clicked on; the Studio side
is where it opens and returns. Tiles load at 600px and the opened piece
swaps to its 1400px file once decoded. Block: `src/components/GatherBlock.astro`, script
`src/scripts/gather-block.ts`, styles `src/styles/parts/22-gather-block.css`;
tested by `scripts/test-gather-block.mjs` and, on the style guide's fixture,
`scripts/test-gather-block-page.mjs`.

**Testing it locally.** The site builds in a container that can reach
Sanity (`npm run build`, then `npx astro preview`). The build's pictures go
through `/img/`, a Cloudflare route the local server lacks; tests answer
pictures with blanks anyway. For screenshots with real pictures, route
`/img/` to the live site and block the service worker
(`serviceWorkers: 'block'`), or it fetches past the route.

## How a change goes live

- **You publish in Studio.** Sanity sends a webhook to GitHub (`sanity-publish`).
  That runs *Deploy to production*, which builds the site, checks the build
  against `scripts/check-production-build.mjs`, and uploads it to Cloudflare.
  About three to four minutes. Setup: `docs/sanity-publish-webhook.md`.
- **Code lands on `main`.** The preview site rebuilds (*Deploy to Cloudflare
  Pages*). It does **not** go to the real domain. Production only deploys from a
  Sanity publish, or by hand (Actions, *Deploy to production*, *Run workflow*,
  tick *publish*).
- **Studio changes** (anything under `studio/`) redeploy the Studio on their
  own (*Deploy Sanity Studio*).
- **Preview vs live.** The preview build sets `PUBLIC_IS_PREVIEW`, shows
  drafts, and tells search engines to stay away. Production never sets it, and
  the production gate fails a build that does.
- **Drafts on the preview** rebuild by themselves once the draft webhook exists
  (`docs/sanity-draft-webhook.md`; it is a manual setup step).

## Secrets and settings

Values are never in the repo. Names, and where each is set:

**GitHub, Settings > Secrets and variables > Actions**

| Name | Used for |
|---|---|
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Uploading the site to Cloudflare Pages |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` | Reading and writing the `rdc-images` bucket at build |
| `SANITY_API_TOKEN` | Reading content, including drafts for the preview build |
| `SANITY_DEPLOY_TOKEN` | Deploying Studio (needs the deployStudio permission) |
| `SANITY_STUDIO_UPLOAD_TOKEN` | Studio's video upload |
| Variables: `TURNSTILE_SITE_KEY`, `PREVIEW_SITE_URL`, `SANITY_STUDIO_UPLOAD_URL` | Non-secret settings |

**Cloudflare Pages, Settings > Environment variables**
`TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `CONTACT_NOTIFY_EMAIL`,
`CONTACT_FROM_EMAIL`, `UPLOAD_TOKEN`, `VIDEO_PUBLIC_URL`, plus the `DB` (D1) and
`VIDEO_BUCKET` (R2) bindings. Details: `docs/contact-form-setup.md`.

**Sanity, manage.sanity.io:** the publish webhook, and the API tokens above.

If you lose access to any of these, the accounts to recover are GitHub,
Cloudflare, Sanity, Resend (form email) and the domain's DNS (it is in
Cloudflare).

## When something breaks

- **A deploy failed.** *Deploy alarm* opens a GitHub issue when a deploy or the
  build check goes red. Open the run in the Actions tab; the failing step is
  named.
- **The live site shows old content.** A publish did not trigger a deploy. Run
  *Deploy to production* by hand, with *publish* ticked.
- **The live site is broken after a deploy.** Find the last good commit, then
  run *Deploy to production* on that commit with *publish* ticked. That
  redeploys the old build. DNS is not involved.
- **Studio is broken after a deploy.** Revert the commit that touched
  `studio/`; the Studio redeploys by itself.
- **The contact form fails.** Check Cloudflare Pages > Functions logs, then the
  Turnstile and Resend settings (`docs/contact-form-setup.md`).
- **Going back to Webflow.** DNS: put the old records back (`docs/launch.md`).

## Looking after it

- **Dependencies:** Dependabot opens one grouped pull request a month for the
  site, Studio and the Actions. It skips major versions on purpose; those are
  done one step at a time, with the build checks and a screenshot comparison
  against the old build. Currently Astro 7, Sanity Studio 6 and React 19, on
  Node 22.23 or later (Astro 7's minimum; the workflows install the latest 22).
- **Two settings the upgrades depend on.** `compressHTML: true` in
  `astro.config.mjs`: Astro 7's default drops spaces where a template line
  ends in a tag, so words run together. And since visual editing 6 the
  editing overlay comes as two files, `sanity-visual-editing.js` and `.css`;
  `scripts/build-overlay.mjs` makes or deletes both, and the production gate
  fails if either ships.
- **Known open advisories:** the site's `npm audit` is clean. Studio's lists
  three (js-yaml, minimatch, smol-toml), all inside Sanity's own command-line
  tool (`@sanity/cli`). That runs on a developer machine or in CI, never in
  the Studio Chris uses or for visitors, and they clear when Sanity updates
  it.
- **Content backup:** a weekly export of the Sanity dataset runs in *Back up
  Sanity content* and is kept for 90 days as a workflow artifact. To restore, see
  `.github/workflows/backup-sanity.yml`.
- **Tests:** the build check runs on every push; `DEAD.md` lists what has been
  cut from the repo and why.

## Known test failures

Two checks in `scripts/test-merch-view.mjs` fail: the rows beside an opened shirt
should reach 75 to 101 percent of its height, and on a phone the merch should
out-size the wordmarks. A set of 25 or more pieces lays out in whole rows and
cannot always meet either at every width, so this is a design decision (relax
the targets, or change the layout), not a regression. The portfolio's grid also
deals its tiles in a new random order on every build, so layout measurements
vary slightly between runs.
