# Pretend clients

Agents play clients in made-up Rooms, using only pictures of the screen and taps, to find where real people would get stuck.
They are not real people: this finds places to look at, not how often something happens.

Nothing here reaches the internet, a real Room, email or Sanity. `rig.mjs` runs the real Room code against an empty
in-memory copy and answers every request itself. The pages show `rumeaudesign.co` in the address, but they are not the live site.

## Run it

1. In the checkout to test: `npm ci`, then `node scripts/fetch-fonts.mjs && node scripts/build-overlay.mjs && npx astro build`.
   The Rooms tool comes from the committed `public/rooms-admin/`.
2. `node scripts/pretend-clients/rig.mjs` and wait for `READY`. Leave it running. Stop it by its process id with `kill -9`.
   - `PRETEND_SRC` another built checkout, such as a branch. `PRETEND_OUT` where pictures go (default `dist-demo/pretend-clients`).
   - `PRETEND_PORT` (4500), `PRETEND_PEOPLE` such as `1,3`, `PRETEND_SHARP=2` for pictures a person will look at.
3. Give each agent a number, `jobs.md`, and one paragraph about who they are. Run clients first, then number 9 (Chris).
4. `scripts/pretend-clients/person N __state` shows what reached Chris and what was under each tap. The agents are not told about it.

| N | Room | Screen | Who |
|---|---|---|---|
| 1, 2 | Pitch | phone; laptop | in a hurry and undecided; nearly decided, with two questions |
| 3, 4 | contract and deposit | laptop with larger text; phone | careful, not good with computers |
| 5, 6 | final files | laptop; phone | needs a file for the sign maker; happy, wants to thank and refer |
| 7, 8 | first sketches | laptop with larger text; small phone | afraid of losing work; likes none of them |
| 9 | the Rooms tool | laptop | Chris, finding out what the eight said |
| 11 + 12, 13 + 14 | one Room made from nothing | client on a phone, Chris on a computer; client on a laptop, Chris on a phone | run each pair in its own rig: `PRETEND_PEOPLE=11,12` |

## Rules that made the results usable

- Let clients text. Real ones mostly look, scroll and text back, so using a box on the page is a bonus, not the goal.
- Have them describe the page from memory after closing it. That shows what made sense, not only what worked.
- Give a person and a situation, never a list of jobs. A list tells them what the page can do.
- The welcome words never say what to press.
- Repeat every problem yourself before reporting it. Drop what cannot be repeated and what the rig caused.
- Run each kind of Room twice. Say so when only one of them hit something.
- Compare what each person believes they sent with what `__state` says arrived.
- Keep broken apart from confusing, and list what worked.

The person playing Chris also has `clear`, `pick` (a choice from a list) and `choose pictures | sketches | files`. `text` sends
whatever link was last copied in the tool. `__all` shows every text, email and note; `__days 3` moves time on.
