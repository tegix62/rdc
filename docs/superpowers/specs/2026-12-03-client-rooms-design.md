# Client rooms (`/for/<company>`) — design

Status: approved by Chris; watermark to be supplied by Chris later. 3 December 2026.

## Intent

Chris runs brand-identity jobs (mostly merch and apparel companies, sometimes
video) through texts, Loom videos, a Notion CRM and Google Drive zips. The
Notion client portal goes unused: it comes from a template, clients don't click
it, so he stops updating it. Sketch rounds are prepared by hand every time:
scan, slice, lay out a mosaic, downsize, watermark, add a disclaimer.

A **room** is one private page per client, in the site's own design, that
carries a job from pitch to handoff:

- it shows the **current phase first**, with every earlier phase kept below as
  the record;
- it keeps **every note and decision** visible across phases, so the project is
  held to what was agreed (against scope creep and flip-flopping);
- it is where final files are **handed off**, replacing the Drive zip;
- once the job ends, the process material goes **private again**; the client
  keeps watermarked low-res mementos, Chris keeps everything.

The same thing starts life as a **pitch room**: a tailored selection of
existing portfolio work sent to a prospect, which can grow into the job room.

The principle running through it, from Chris: **no AI hand in the design.**
The room uses the site's existing design; anything new that's visual is his
call, from mockups he reviews.

## Goals

1. A room per client at `rumeaudesign.co/for/<company>`, unlisted and truly
   private (content never sits in a public file or a public bucket).
2. Phases come from **job templates** (Brand identity as the default; Video;
   more addable). A room's phases can be edited after it's created.
3. Sketch rounds: upload raw images, get numbered, downsized, watermarked,
   disclaimed versions shown to the client automatically.
4. A notes ledger across the whole job, with decisions the client can confirm.
5. Loom updates by pasting a link.
5a. Scope of work kept accountable without gamifying revisions.
5b. Email to Chris when clients act in the room or first view it.
6. Are.na moodboard shown in the room, with stable numbering and pinned anchors.
7. Handoff of final files from the same room.
8. Asking for a review and referrals at the project's high point.
9. Clients get in without a password to remember.

## Non-goals

- Replacing Notion as the CRM. Rooms replace only the unused client portal.
- A moodboard editor on the site. Are.na stays where boards are built.
- Making clients use the site to talk. Text and email remain the default
  channel; on-page input is optional.
- Sketch slicing from scans (separate project, after this one).
- The Photoshop/Illustrator data feed (separate project).

## Anti-goals (failure even if it works)

- **Review gating.** No star screen that routes only 5-star clients to Google.
  Everyone gets the same ask. (Google's review policy bans gating.)
- **Private material in Sanity's public dataset or the public video bucket.**
  The dataset is public-read (see `db/schema.sql`); anything put there leaks.
- **Cookies or trackers on the public site.** The sign-in cookie exists only
  on `/for/*` for invited clients.
- **Claude-chosen visual design.** The room page is assembled from the site's
  existing type, blocks and spacing; new visual elements get Chris's review.
  The Studio tool follows Chris's Studio style (hard edges, 1px boxes, opaque
  1px selection, compact, no pills).
- **A room that silently renumbers.** Numbers are how Chris and clients talk
  ("I like 3 and 14"); once given, a number never changes.

## Constraints

- Site is static Astro on Cloudflare Pages. Rooms need Pages Functions (server
  code), which the repo already uses (`functions/api/*`, `functions/img/*`,
  `functions/_middleware.ts`).
- Functions free tier: 100,000 requests/day, already watched
  (`public/_routes.json`). Rooms are low-traffic but every room request counts.
- Sanity bandwidth ran out once (Oct 2026); private files must not route
  through Sanity.
- The existing R2 bucket (`VIDEO_BUCKET`) is **public** (`VIDEO_PUBLIC_URL`).
  Rooms need a separate, private bucket with no public URL.
- `?for=` already exists as a portfolio audience parameter (`LandsView.astro`).
  `/for/<company>` is a path, so no collision, but the naming overlaps.

## Approaches considered

- **A. Everything in Sanity on a paid private dataset.** Easiest to edit (stock
  Studio forms), but a monthly cost, two datasets to switch between, and file
  privacy on Sanity's CDN would need confirming.
- **B. Studio as the editor, Cloudflare holds the data. (Chosen.)** A Rooms tool
  inside Studio writes through Functions to D1 (rooms, phases, notes, picks)
  and a private R2 bucket (sketches, finals). Private by construction, free at
  this volume, originals stay on Chris's own account. Same call the repo
  already made for enquiries. Cost: the room editor is custom-built.
- **Dropped: split each room across Sanity and Cloudflare.** Two homes per
  room; a mistake leaks.

Chris picked B.

## Decided by Chris

- URL: `/for/<company>`.
- Job templates with modular phases; Brand identity is the main one; video jobs
  need a different timeline.
- Clients *may* pick, comment and confirm on the page; Chris also logs what
  arrives by text/email himself. Both end up in the same ledger.
- Moodboards stay on Are.na. The room reads the channel via Are.na's API, with
  a rainy-day fallback (Chris asked for the embed; private channels can't
  embed, so the fallback is the last good copy, plus the embed for public
  channels — see The client's view).
- Final files are typically small. Email Chris on client activity and views.
- Automatic watermarking and downsizing: yes.
- No review gating.
- Process material goes private after the job; client keeps watermarked low-res
  mementos.

## The design

### Data (D1 + private R2)

- **Template**: name; ordered list of phase names. Seeded: *Brand identity*
  (Moodboard & discovery → Rough sketches → Directions → Preliminary →
  Refinement → Vector → Handoff) and *Video* (phases to be named by Chris).
- **Room**: company name, slug, status (pitch / active / closed / off), template it
  started from, intro note, Are.na channel URL, review link, created/closed
  dates.
- **Person**: name, email, the room they belong to, their personal link token,
  revoked flag. A room can have several people.
- **Phase**: belongs to a room; name, order, status (upcoming / current / done),
  dates. Exactly one current phase per active room.
- **Item**: belongs to a phase; kind (sketch, image, Loom, file, portfolio
  reference, text); **number** (per room, assigned on creation, never reused or
  changed); R2 keys for original and client-facing version; caption.
- **Note**: belongs to a room, optionally to a phase and/or items; text; author
  (Chris or a person); source (on page / text / email / call); status (open /
  addressed / **confirmed**); timestamps; who confirmed and when.
- **Pick**: a person marking an item as liked.

Confirmation *(Claude's call)*: any invited person can confirm a decision;
the note records who and when. A confirmed note is locked. If Chris needs to
change it, he writes a new version; the old one stays visible, marked
superseded, with its confirmation intact.

### Access

- Each invited person gets a personal link (`/for/<company>?k=<token>`). Opening
  it sets a long-lived, `/for/<company>`-scoped, HTTP-only cookie and strips the
  token from the address bar. No password.
- Chris can revoke a person; a revoked token and its cookie stop working
  immediately.
- A middleware/Function on `/for/*` checks the cookie on every request and
  serves the room's HTML and files only to valid people. Room files are
  streamed from the private R2 bucket through this Function, never by a
  public URL.
- Optional expiry per room; when it passes the room behaves as **off**.
- First-opened timestamp per person is recorded (no other tracking).

### The client's view

Top to bottom:

1. Company name and Chris's intro note.
2. **Current phase**: its Loom (if any), its items, numbered large and clear.
3. **Notes ledger**: decisions and open notes; confirmed decisions marked with
   who confirmed and when. Clients can add a note, attach it to item numbers,
   and confirm a decision Chris has written up.
4. **Moodboard** from Are.na: anchors (1–3 pinned pieces) first, then the rest,
   with stable numbers. Channels are usually **private** and stay private: the
   Function reads them with Chris's Are.na token (a server secret) and serves
   the images through the room, never hotlinked. Rainy-day fallback: the last
   successful read is kept (board data in D1, images in private R2) and shown
   if the API fails. The Are.na embed is offered only for public channels.
5. **Earlier phases**, collapsed, in reverse order.
6. At handoff: the **files** section (formats, lockups, colour and
   positive/negative variants), downloadable individually or as one zip.
7. At the high point (Chris chooses when): the **review and referral ask**.
   Same link to Google for everyone, plus a private "anything to tell me?" note
   and a referral form (name + how to reach them), stored in D1.

Pitch rooms show only (1) and a selection of existing portfolio projects
referenced from Sanity, rendered with the site's existing case-study blocks.
Turning a pitch room into a job room keeps its link and adds phases.

### Scope

From Chris: keep the scope of work accountable without gamifying revisions.

- Each room has a **scope block** at the top of the ledger, written by Chris
  from the contract: the final deliverables, and the revision rounds included
  in his own words (it varies per project, so free text, not a counter).
- The scope block states the line between **internal process deliverables**
  (sketches, rounds, moodboards: for review, property of the designer) and
  **final deliverables** (what the client receives at handoff), in the same
  wording as Chris's contract.
- Chris can mark any note **outside scope**. It becomes a change request with
  his note on time/cost, which the client confirms like any decision.
- Round counts are visible to Chris in the Rooms tool, not on the client page.

### Email

Sent through Resend, already used by `functions/api/contact.ts`.

- **To Chris**: when a client adds a note, confirms a decision or change
  request, sends a referral or private feedback, and when each person first
  opens the room and first opens each new phase *(Claude's call: per phase,
  not every visit, to avoid noise)*.
- **To clients**: none automatically. Chris tells them by text as now
  *(Claude's call; easy to add later)*.

### Numbering

- Sketches/items: per room, sequential in order of upload, across all phases.
- Moodboard: per room, sequential in order of addition to the Are.na channel
  (first seen by the site). Removed blocks keep their number retired.
- Numbers are shown on the item, large, in the site's type.

### Watermarking and downsizing

- Chris uploads originals in the Rooms tool. At upload, the tool produces the
  client-facing version: longest side capped (default ~1600px), watermark tiled
  across the image, disclaimer line. Both go to private R2.
- Disclaimer text (default, editable in tool settings): "Internal deliverable.
  Property of Rumeau Design Co. For internal process review only; not a final
  deliverable."
- Changing the watermark or disclaimer later regenerates client versions from
  the originals in bulk.
- The **watermark design itself** (mark, opacity, tiling) is Chris's to
  supply/approve, not invented.

### After the job

Room statuses: **pitch → active → closed → off** *(Claude's call)*.

- **Closed**: the client still opens the room and sees the final files, the
  watermarked phases as a memento, and the notes ledger read-only. Looms,
  moodboard and on-page input are gone. Process originals stay in R2 for Chris
  only, as always.
- **Off**: the link shows "this room is closed" and nothing else. Expiry
  leads here.

Chris can later pull process material into a public case study by uploading it to Sanity himself (no automatic copy).

### The Rooms tool in Studio

A Studio tool (like the existing nav tools) that talks to admin Functions.
*(Claude's call)*: not the `upload-video.ts` shared-secret pattern, because
that token is bundled into the public Studio JavaScript. Admin endpoints sit
behind Cloudflare Access (Chris's own login). Screens: room list; room editor (people, phases, items with
drag-in multi-upload, notes ledger with "log a note from text/email", Are.na
link, review link); templates; settings (watermark, disclaimer). Copy-link
button per person.

### Order of work *(Claude's call)*

Data, access and admin Functions first; then a **mockup round with Chris**
for every new visual element (item numbers, ledger, collapsed phases, files
section, review/referral ask, Rooms tool screens) before the room page and
tool UI are built. A stand-in watermark is used until Chris supplies his.

## Left to the builder

- D1 schema details, migration files, and R2 key layout.
- Rendering the room: server-rendered by a Function using shared components, or
  a static shell that fetches JSON after the cookie check. Either is fine as
  long as no room content is in the static build output.
- Image processing at upload (browser canvas vs. a Worker) as long as the
  client never receives an original.
- Are.na API caching (cache channel reads at the edge for a few minutes to save
  Functions/API calls).
- Zip generation for handoff. Files are typically small (logo packs:
  PNG/JPEG/SVG/PDF/AI), so uploads through a Function and an on-request zip
  are fine.
- Rendering pitch rooms' portfolio references at request time (case-study
  blocks currently render only at build).
