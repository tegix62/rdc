# DEAD.md

What is unreferenced, unreachable in production, or has already done its one
job. Measured against `main` at `c01ff17`, by tracing imports rather than by
reading comments.

**Phase 1 is done.** The rest is below, with the reasons it was left.

---

## Done — 155 files, 12,528 lines

One-shot workflows and the scripts only they called. Nothing in `src/` imports
a workflow or a script, and none of these are in the build chain, so this
removed nothing a visitor can reach.

| | before | after |
|---|--:|--:|
| `.github/workflows/*.yml` | 149 | **72** |
| `scripts/*.mjs` | 193 | **115** |

**77 workflows**, by category:

- **Diagnostics** fired once to answer one question — `diagnose-*` (32)
- **Measurements and probes** — `measure-*`, `probe-*` (11)
- **Debug one-offs** — `debug-*` (4)
- **Live checks against a deploy** — `check-*` (11)
- **Audits superseded by `audit.yml`** — `audit-case-study-fields`,
  `audit-grid-item-fields`, `audit-onpage`, `audit-page-resolution`,
  `audit-passthrough`, `audit-tile-quality`
- **Migrations that already ran and must never run again** —
  `migrate-captions-to-rich-text`, `migrate-credits-to-rich-text`,
  `migrate-summary-to-rich-text`, `clear-dead-tile-fields`,
  `remove-retired-types`, `unpublish-blog-posts`, `fix-text-in-sanity`,
  `load-image-license-info`, `list-and-delete-submissions`
- **Spent one-offs** — `trace-constellation`, `read-reference-site`,
  `screenshot-pages`

**78 scripts**, each reachable from nothing but a workflow in that list.

### Verified before deleting

- Every script named in `package.json` still exists
- Every script named in a surviving workflow still exists
- No surviving script references a deleted one
- `scripts/lib/` untouched — the build chain
  (`fetch-fonts → build-overlay → astro build → inline-critical-css →
  contact-redirect → proxy-images → hide-emails`) is intact

### One known cost

Six source comments cite a script that is now gone, as the provenance of a
measurement:

```
src/components/SiteFooter.astro   → audit-a11y-seo.mjs
src/lib/collage.ts                → diagnose-collage-page.mjs
src/lib/world.ts                  → tune-lands.mjs
src/lib/image.ts                  → diagnose-one-image.mjs, diagnose-sharpness.mjs
src/lib/imageProxy.ts             → measure-image-speed.mjs
studio/schemaTypes/caseStudy.ts   → audit-case-study-fields.mjs, audit-grid-item-fields.mjs,
                                    migrate-summary-to-rich-text.mjs
```

They are comments, not imports — nothing executes. Left in place on purpose:
each records *what was measured and what it found*, which is the part worth
keeping. The script itself is recoverable from history if the number is ever
challenged.

### Kept on purpose, though dispatch-only

- `notify-failure.yml` — the Deploy alarm. It triggers on `workflow_run`, when
  any deploy or the build check completes, and opens an issue on failure. An
  earlier version of this file said it had no trigger and might never have
  worked. That was wrong: the scan's pattern listed push, schedule,
  pull_request and workflow_call, and not workflow_run.
- `delete-branch.yml`, `inspect-pages-env.yml`, `check-email-dns.yml`,
  `verify-studio-deploy.yml`, `find-asset.yml`, `freeze-layouts.yml` — hand
  tools.
- Every `test-*.yml` — they exercise code that still exists. Deleting them
  would remove coverage, not debris.

---

## Not done: the `/next/` prototype — 14 routes, 4,132 lines

All fourteen carry the `PUBLIC_IS_PREVIEW` gate, so production builds **zero
pages** from them. By the mechanical test they are the largest dead thing in
the repo.

**They were left alone, and the list should probably not reclaim them.**

Four weeks ago this directory held 7 routes. It now holds 14, and only 6 of the
original names survive — `shapes` is gone; `copier`, `free`, `friend`, `ideas`,
`issue`, `letters`, `mosaic` and `register` are new. It is not a graveyard, it
is a sketchbook, and it turns over faster than it accumulates dust. `friend` in
particular looks like live thinking.

A deletion checklist is the wrong instrument here. If this directory needs
managing, the question is "which sketches are finished with," and only you can
answer it.

```
next/[page]        next/cluster   next/copier   next/free      next/friend
next/front         next/ideas     next/index    next/issue     next/letters
next/moments       next/mosaic    next/register next/road
```

Deleting any of them also orphans `src/components/next/MomentPic.astro`
(`moments` only) and `studio/schemaTypes/roadStop.ts` (`road` only — it would
need removing from `studio/schemaTypes/index.ts` and `studio/structure.ts`
too, and its documents deleting in Studio).

---

## Not done: small preview-only surfaces

- **Collage detail pages** — 436 lines. `collage/[piece]`, `collage/lens/[piece]`,
  `collage/study/[piece]`, all preview-gated. `/collage` itself is live, as are
  `lib/collage.ts` (used by `about`) and `Loupe.astro` (used by
  `portfolio/up-close`). Left because the collage work is active.
- **Picks** — 119 lines plus `functions/api/picks.ts`. Left because
  `LandsView.astro` references `api/picks`, and LandsView is now live on four
  surfaces — `/portfolio`, the homepage, `work/[slug]` and `picks`. Confirm
  that call sits inside a preview branch before touching the Function.
- **Votes** — `lib/votes.ts` and `functions/api/votes.ts`, reachable only
  through `portfolio.astro`'s `VOTES = IS_PREVIEW` gate. Removing them means
  unpicking that branch by hand; a surgery, not a deletion.
- **`src/pages/hello.astro`** — 20 lines. A commit calls it "the original
  homepage kept at /hello as a landing page", so it may be deliberate.

---

## Not done: judgement calls

- **Three section types rendered but empty in every document** —
  `statCalloutSection`, `achievementsSection`, `aestheticRangeSection`. The
  Webflow layouts in `studio/migration/data/caseStudyLayouts.json` *do* use
  statCallout (Hug a Mug) and achievements (DumpStat, Adelante), so these are
  waiting on content, not dead. See `CASE-STUDIES.md`.
- **Ink Mode's five riso paper stocks** — built, shelved on purpose, only
  `press` reachable. Deleting them forecloses the Archive-view direction.
- **`Panorama.astro`** — *"PROTOTYPE. Nothing in Studio makes one of these
  yet."* Rendered on `/style-guide`, so not unreferenced, just unused in real
  content.
- **The `/ms-paint` Sanity document**, retained after its route was removed.

---

## Do not touch

Traced by import on `c01ff17`. Every one is reached from a live page.

| File | lines | Reached from |
|---|--:|---|
| `src/lib/world.ts` | 1,961 | `LandsView` → portfolio, homepage, `work/[slug]`, picks |
| `src/lib/typeCluster.ts` | — | `portfolio.astro` |
| `src/lib/cluster.ts` | — | portfolio, up-close, `TypeView`, `LandsView` |
| `src/lib/spiralCluster.ts` | — | `typeCluster` → portfolio |
| `src/lib/museumLabel.ts` | — | portfolio, collage, up-close |
| `src/lib/clusterCard.ts` | — | portfolio, up-close |
| `src/lib/collage.ts` | — | about, collage |
| `src/components/portfolio/LandsView.astro` | 1,529 | portfolio, homepage, `work/[slug]`, picks |
| `src/components/Loupe.astro` | — | up-close, about, collage |

`world.ts` is worth a note. `main`'s tip says *"the endless world trial is
shelved,"* but the trial is shelved, not the code: `LandsView` still imports it
and LandsView is live on four surfaces. It is now the third-largest file in
`src/`, serving a shelved idea. That is a refactor, not a deletion.

---

## Re-deriving this list

```python
# python3 - <<'EOF'   (from the repo root)
import os,re,glob
keep,oneshot=[],[]
for f in glob.glob('.github/workflows/*.yml'):
    on=re.search(r'\non:(.*?)\njobs:',open(f).read(),re.S)
    blob=on.group(1) if on else ''
    (keep if re.search(r'\bpush:|\bschedule:|\bpull_request:|\bworkflow_call:|\bworkflow_run:|\brepository_dispatch:',blob)
          else oneshot).append(f)

scripts=[os.path.basename(p) for p in glob.glob('scripts/*.mjs')]
surv={s for s in scripts if s in open('package.json').read()}
for f in keep:
    t=open(f).read(); surv|={s for s in scripts if s in t}
grow=True                      # follow script-to-script imports
while grow:
    grow=False
    for s in list(surv):
        try: t=open('scripts/'+s).read()
        except: continue
        for o in scripts:
            if o in t and o not in surv: surv.add(o); grow=True
print(len(oneshot),'dispatch-only /',len([s for s in scripts if s not in surv]),'unreachable')
# EOF
```

Reachability is the easy half. Whether a thing is *finished with* is the half
the script cannot answer, and `/next/` is the proof.

---

## The actual problem

Neither of these is dead. Both are live, load-bearing, and still growing — and
together they are a bigger obstacle to understanding your own site than
everything above.

| | four weeks ago | now |
|---|--:|--:|
| `src/styles/global.css` | 10,563 | **11,054** |
| `src/pages/portfolio.astro` | 5,149 | **5,360** |

Phase 1 removed about 12,500 lines without touching anything a visitor sees.
Those two files are 16,414 lines, and that is where the rest of the work is.
