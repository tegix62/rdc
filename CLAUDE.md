# Notes for Claude sessions in this repo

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
- Look: two fonts (Inter Tight, Gothic A1), navy/ink/white/light gray plus one alert red,
  square corners, no transparency, no gray text, no dots in copy.
- Do not merge, deploy or open PRs unless Chris asks.
