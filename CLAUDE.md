# Notes for Claude sessions in this repo

## UI rules

Before changing anything a person sees or presses, read `docs/ui-rules.md`: how things behave, how they look, and which shared part to
use. It is the one copy; the lines on look below point to it. After changing a shared part run `node scripts/build-parts.mjs` and
commit `public/parts/`.

## One set of parts (every change, not only layout)

The code was unified in December 2026 (`docs/refactoring.md`). Keep it that way:

- Look for an existing part before building one (`docs/ui-rules.md` names the shared ones). Improve that one, so every
  place gets it.
- Remove what you replace, in the same piece of work.
- Run `npm test` before merging, and add a test for any bug you fix (`npm test -- quick` while working).
- Four checks hold this (`test-one-place`, `test-nothing-left`, `test-size`, `test-twins`). When one fails, use the shared
  part or remove something; do not just raise a number in `scripts/limits.json`.
- If something cannot be shared yet, tell Chris and add it to `docs/refactoring.md`.

`docs/refactoring.md` also holds what is still open. Read it before refactoring or fixing anything a review found, and
tick or add items in the same commit as the work.

## Rooms (client rooms and the Rooms admin tool)

Before doing ANY work on Rooms (the client room pages under `/for/`, the Studio Rooms
tool in `studio/tools/rooms/`, uploads, sketches, layouts, contracts, phone or desktop UI),
read `docs/superpowers/specs/2026-12-16-rooms-ux-overhaul-design.md`. It records what is
built, what is only designed and NOT built, decisions Chris has made, and open questions.
Mockup sources are in `docs/superpowers/specs/rooms-ux-mockups/`.

Short rules that are easy to get wrong:
- After changing any Rooms tool or `StudioLook` file, run `node scripts/build-rooms-admin.mjs`
  and commit `public/rooms-admin/`.
- On narrow screens use the plain `RoomsTextInput` / `RoomsTextArea` / `RoomsCheckbox` wrappers, never
  Sanity UI text fields or checkboxes (text fields leave the top of the page unpainted on iOS Safari; the
  Sanity checkbox is an invisible full-size input that kept toggling on taps elsewhere).
- Clients must only ever receive the watermarked client copy of a sketch, never the original.
- Look: `docs/ui-rules.md`.
- Do not merge, deploy or open PRs unless Chris asks.

## One layout across the site

Read `docs/superpowers/specs/2026-12-18-one-layout-across-the-site-design.md` before layout work on pages, posts or Rooms.

- Layout work that is not about fitting a screen goes in the shared layout code (`src/lib/layout`), never only in a
  Rooms or post folder. Shared features are switched on for pages or rooms only when Chris asks.
- One set of parts (Chris): pages, case studies, blog posts and Rooms share one direction. Before building or improving a
  button, icon, colour, or a way to pick, drag or type, look for the shared one and improve that, so every place gets it. Never make a
  second version in one tool. If a place cannot use the shared one yet, say so to Chris and add it to the table under "One set of
  parts" in the spec.
- Before committing layout work run the goldens (`node scripts/test-goldens.mjs`); both room and layout cases must
  stay identical.
- Use Chris's words, not new names. Pictures and text (code: `sections[]`, `mediaRowSection`); the layout; the
  grids Gerstner, Six, Times, Tufte, Room (code ids `mobile`, `six`, `times`, `tufte`, `room`; `rail` is the first Times,
  kept for Rooms and layouts saved on it; never say lattice or Rail to Chris);
  Shuffle, Try another, Keep, Arrange by hand; Mosaic block; Edge to edge; the Pages tool.
- A new kind of block is three things: an entry in `src/lib/blocks.ts`, its type in the page and case study `sections`
  lists, and a case in `Sections.astro`. `node scripts/test-blocks.mjs` checks all three.
