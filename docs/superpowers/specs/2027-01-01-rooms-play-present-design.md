# Rooms: shuffle that plays, Present, and Pages' words (Chris, 1 Jan: "build")

Status: approved in conversation. All four parts BUILT on branch `claude/hopeful-pasteur-oiklie`, not merged or deployed until Chris
says. Not tried on a real iPhone. What is left is at the end.

## Why

Chris: Rooms is the most confusing part of the site for him; its options are phrases, not things ("your words", "sketches")
where Pages says text, media. Rooms was meant to be fun, even addicting: layouts that look solid, fast. And it is meant to be a
presentation tool, and it reads as a plain one.

Found by running it (1 Jan):
- Shuffle did not touch picture pages. Eight presses, eight sketches: one look on both sketch pages. New updates start on
  "6 to a page", which has one layout. "Dealt" moves them, but shrinks sketches to thumbnails beside the timeline.
- A mood board was dealt with no seed at all, so Shuffle never reached it either.
- Keep held a page's place in the count, not its content: when an earlier page took more, a kept page changed.
- Text has three names and pictures three; most kinds could be used once.
- The client's room has no way to present: no keys, no full screen, the site's menu on top.

## What changes

1. **Shuffle** is the one way pictures are laid out (`inside: 'mix'`). Each press gives every page not kept another
   arrangement: how many pictures (1 to 6, more in a big set), which leads, rows or columns, sometimes an ink or navy page.
   Whole pictures, never cropped, in number order, filling the page. Undo goes back through them. Space bar shuffles.
   The eight Sets pictures go. Grid stays. Mood boards are laid out the same way.
2. **Present**: full screen, one page at a time; arrow keys, space, click or swipe; Escape leaves. In the client's room and in the
   Studio (a draft too), by one piece of code. Pick, enlarge and Yes / No work in it.
3. **Pages' words**: Text, Media, Page first (Media takes pictures, a Loom link or a mood board, as in Pages: Chris, 1 Jan); what only a project has (Questions, Timeline, Agreed, Files...) under Project.
   One list behind every plus.
4. **On the page**: the form beside the page goes; a picked piece opens its own settings.

Does not change: numbers, watermarks, contracts, pay, what has been sent (an update keeps the way it was sent until Shuffle is
pressed on it). A new update always starts on the mix (this replaces "6 to a page" of 24 Dec, which Chris was told).

## Anti-goals

A second layout engine; a second undo; a setting only some screens can reach; a cropped sketch; a sent update that moves by itself.

## Approaches

- **One arrangement engine in the shared layout folder, used by sketches, mood boards and boxes placed by hand (picked).** The old ways
  stay readable for what was sent, and no screen offers them.
- Add variety inside each of the eight Sets: eight engines to keep and the same puzzle on screen.
- Use the Mosaic block's engine: it stretches pictures to fill, and a sketch may not be cropped or stretched.

Present: a layer in the room's own drawing (picked), against a slide export (a second drawing of every page) or the browser's print view.

## Calls made here

- A kept page holds its pictures: how many go on each page is decided once and stays while any page is kept.
- Picture pages are named by their place in the set (`2:s0`, `2:b0`), not in the update, so words added before them do not move them.
- Arranging a picture page by hand gives every picture its own box (up to 12).
- Media: the first shows every picture no other one holds (so nothing sent changes); each of the others lists its own (`items` in the
  update's order, `deck/blocks.ts`). Removing one puts its pictures back in the first. A new update starts with one.
- A mood board comes from an empty Media ("Use a mood board from Are.na"). One to an update, as before.
- A picture stands alone on a page only when it is wide enough to fill it.
- Contents (the list, Stage, date, setups) opens beside the pages from its button and stays as Chris left it on that computer.
- The browser's Escape closes one thing at a time: a picture shown large, then the presentation.
- Present on a phone held upright turns the page sideways to fill the screen, as video players do.

## Added after (Chris: "fix all the still rough stuff")

- A phone edits on the page too: Contents, the plus (on the client's phone view) and Send are the bar; a picked piece's Edit
  opens its settings in a sheet from the bottom. The Content and Layout tabs are gone.
- Select sketches offers "Move to Media 2". Every Media can be arranged by hand.
- Pictures added to a second Media of a sent update stand there for the client at once.

## Save as PDF (Chris, 1 Jan)

- In the Studio the button is called Presentation. Its bar has PDF, beside Close; a client's room does not have it.
- In the Studio, Presentation shows the shape chosen in the bar (16:9 or 3:2; the Phone view gives 16:9), so the PDF is what was
  just seen. A client's room still takes the shape that fits the window.
- The PDF is the same pages with no top line and no buttons; numbers and watermarks stay; a video is a link to it. It goes
  through the browser's print window. With a finger the pages open in a tab of their own first. Not tried on a real iPhone.
- Next, agreed with Chris: pictures from the site in Media (Pages' chooser); the Rooms tab becomes Presentation and its plus makes a
  Client room or a Deck ("Deck" is a suggested name), the unused pitch storage (`pitch_refs_json`) going then; adding a whole
  case study, its pictures trimmed on the way in. Open: whether a Deck may crop pictures to fill a page.

## From your site (Chris, 1 Jan)

- A Media has "From your site": Pages' chooser, picking only. The search finds a picture by the name of any piece holding it.
- Picked pictures go up as dropped sketches do, but with no watermark unless Watermark is ticked.
- A Media has a Numbers tick. It starts off when its first pictures come from the site; a picked one still shows its number.
  Dropped sketches stay numbered and watermarked.
- Nothing is put behind a see-through picture (Chris, 2 Jan): an unwatermarked copy keeps its clear parts, and with Numbers off
  it has no white box or outline on the page.
- Studio only: the standalone Rooms page cannot read the site's work, so it has no button.

## Left

- The phone and computer lists are one (`BlockList`), with one set of settings for a block (`BlockSettings`). An opened
  row holds the words, "Starts a new page", up, down and Remove; "Wording" is no longer a second step.
- The old ways of laying pictures out (`inside` other than `mix`) stay in the code to draw updates already sent.

## Decks (Chris, 2 Jan)

- The Rooms tab is called Presentation. Its list has Decks and Client rooms, each with its own plus.
- A deck is a room with no client (`rooms.deck`): one update, never sent; no link, nobody on it, no stage, timeline or picks.
  The server refuses a link, a person or a send for one, and no address under `/for/` opens it.
- Its pages have no top line, update number or date: the cover reads the deck's name and "Selected work".
- Its pictures are not watermarked or numbered unless asked. Manage is its name, and Close deck / Reopen deck.
- The unused pitch storage is gone from the code (`pitch_refs_json`, item kind `portfolio`); the database columns stay.
- A deck's Media has "Crop to fill" (off to begin with): the same arrangement stretched to the page, pictures cropped.
  Client rooms never crop, and a deck's phone view stays whole.
- A deck's plus offers "Case study": the name and summary to edit, the page's pictures (main picture, then sections; no
  video) with the first six ticked. It goes in as an ordinary Text and Media, unnumbered and unwatermarked; the case
  study is not touched. Only in the Studio, where case studies can be read.
- Its pages start as hand-made ones (`casePages`): the words in a column with the first three pictures beside them, then up
  to six more together. Chris can drag them; Shuffle leaves them until they are given back.
- A deck's pages keep no room for a top line, which it has not got: they stand 2 units from every edge (`rowsOf`), and
  the mix only takes arrangements that fill nearly all of their place. Client rooms are as they were.
- Words (Chris, 2 Jan 2027): one setting of the paragraph composer for blog posts, pages' text, client rooms and decks,
  the firmer one that phones had. A room's or deck's Text has a Justify tick (`justify`). Headings over words are set
  closer, with more room under them.
- InDesign habits (Chris, 2 Jan 2027): no small word left at the end of a heading's line (`tie`); quotes that start a line,
  and in justified words the stops that end one, hang in the margin (composer, `hang`); a heading's capitals start level
  with a picture beside it, and the words keep one distance under it.
