# Brief: a design tool for Rumeau Design Co

Paste everything below the line into a new Claude Code session on the `tegix62/rdc` repo, started from `main`.

---

I'm Chris. I run Rumeau Design Co, a one-person brand identity studio. This repo is my site, rumeaudesign.co: Astro 5, static, on Cloudflare Pages, with a Sanity v6 Studio in `studio/` as the CMS.

I want to explore, with you, a design tool for this site that lets **me** make form, shape and layout. Then the site can be built from what I make. Don't build anything yet. This session is for finding out what the tool is.

## Why

Designing by describing has hit its limit. In another session we built client rooms (`/for/<company>`). I could only steer the layout by typing and by sending rough sketches with a grid drawn over them. Each round lost something. Webflow would have helped somewhat, but even Webflow is mostly code in disguise: boxes, classes and properties. It doesn't help me find form, shape and composition.

The range I want the tool to cover runs from **Eric Timothy Carlson** (loose, wacky, collage-like compositions where things overlap, tilt and break the frame) to **Massimo Vignelli** (strict, intricate grid systems where everything locks to a unit). I want both, sometimes on the same page: a disciplined grid I can break on purpose.

## A firm rule

**No AI hand in the design.** The visual decisions are mine. Your job is to build the instrument, the plumbing, and the bridge from what I compose to the live site. You don't propose visuals, fill in layouts, or "improve" compositions. If something needs a visual default, use the site's existing styles, or something deliberately plain that's obviously a placeholder, and say so.

## How to work with me

- Use the brainstorming skill. Ask me **one question at a time**, multiple choice where possible. I don't have the full picture yet; draw it out of me.
- Show, don't describe. When a choice is visual, make small clickable mockups (artifacts) using the site's real tokens and real content, and let me react. I choose from real mockups, not from descriptions.
- Keep it compact. I dislike trendy web spacing: big margins, padding, white space. Start tight.
- My visual taste for interfaces: hard square edges, 1px rules and boxes, no rounded pills or squircles. Selected state is one opaque 1px edge or an inverted fill, never a translucent border. A heavier bottom edge only on rare, small, locked-in buttons. Grids "with gaps" read as unfinished to me.
- Be a colleague: direct, no compliments, no apologies.

## What the tool has to serve

These are existing surfaces it should be able to build or rework. Read them before asking me anything.

1. **Client rooms**. Not merged yet; they live on the branch `claude/lucid-cannon-67gz2e`. Run `git fetch origin claude/lucid-cannon-67gz2e` and read the files with `git show FETCH_HEAD:<path>` (or check that branch out into a worktree): `src/pages/room-shell.astro`, `src/scripts/room/room.ts`, `src/styles/room.css`. The spec is `docs/superpowers/specs/2026-12-03-client-rooms-design.md`. The current layout is a three-column top: phases | words and numbered thumbnails | large view. I'm not satisfied with it, and it's the first test case for the tool. There's a working clickable demo, built on that branch with `node scripts/build-rooms-demo.mjs`.
2. **The page builder**: the case study and page sections, `studio/schemaTypes/caseStudySections.ts` rendered by `src/components/Sections.astro`.
3. **The portfolio gather**, the "mini grid" that opens around a piece on `/portfolio`: `src/scripts/portfolio/` (styles per view in `src/scripts/portfolio/styles/`). It's the site's flagship. I want room for unique views later, such as a noise-scattered cluster. Crop rule: photos may crop following the Studio hotspot; logo marks never crop, they sit in a hairline box with air.
4. **Reformatting existing pages** later, without me hand-editing code.

Site tokens are in `src/styles/parts/01-base.css`: navy `#002885` on white, Inter Tight for headings, Gothic A1 for body, `--content-width: 72rem`. There are CI checks on layout already (`check-grid-spacing`, `freeze-layouts`, many `test-*` workflows): find out what they guard.

## Questions to explore with me, not to answer for me

- Where do I compose? Inside Sanity Studio (a custom tool or input), a standalone canvas, or something I already own (Figma, Illustrator, paper)? Tool-building is mine to decide.
- What does a composition **become**? A layout spec the site renders, a reusable template that content flows into, a one-off art-directed page, or a mix?
- How do grids work as material? Vignelli-style unit systems I define (columns, baseline, modules), saved and reused across rooms, case studies and the gather, with free Carlson-style placement on top that can snap, overlap, rotate or break out.
- How do layouts survive real content? A room has 2 or 40 sketches; a case study has one image or twelve. What I set versus what flexes.
- How does it hold up on a phone? Do I compose a phone version myself, or set rules for how a layout reflows?
- What's the smallest first version that would have let me design the client room myself this week?

## What I want at the end of this session

A short written design for the tool, saved under `docs/superpowers/specs/`, that I've approved. It should give the smallest first version and say which surface it proves itself on (probably client rooms). Then we plan the build in a later session.

Two operational rules: open PRs only when I ask; and private client material must never go into the public Sanity dataset or a public bucket.
