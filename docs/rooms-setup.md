# Client rooms — one-time setup

Client rooms (`rumeaudesign.co/for/<company>`) run on Cloudflare, next to the
contact form. The code is in place; these steps are the parts only you can do
in the Cloudflare dashboard. Until they're done, `/for/...` links just say
"This link isn't valid." and nothing else changes on the site.

Design: `docs/superpowers/specs/2026-12-03-client-rooms-design.md`.

## 1. A private bucket for room files

Sketches, finals and moodboard copies live here. It must **not** be public:
the site streams files to invited clients itself.

1. Cloudflare dashboard → **R2** → **Create bucket**. Name: `rdc-rooms`.
2. Leave **Public access** off. Don't connect a custom domain.
3. **Workers & Pages** → the site's Pages project → **Settings** →
   **Bindings** → **Add** → **R2 bucket**. Variable name `ROOMS_BUCKET`,
   bucket `rdc-rooms`. Do this for **Production** (and Preview if you want to
   try rooms on the preview site).

## 2. The rooms tables

Same database as enquiries (`rdc-enquiries`, already bound as `DB`). From the
repo folder:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms.sql
```

(No terminal? In the dashboard, Storage & Databases -> D1 -> `rdc-enquiries`
-> Console, paste the SQL itself, not the command, with the `--` comment lines
removed; the console says "No SQL statements detected" on a file that starts
with comments.)

Safe to run again later; it only adds missing tables. It does **not** add new
columns to tables that already exist, so:

**If you ran `db/rooms.sql` before 8 December 2026** (before room decks), run
the upgrade once as well:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-08-decks.sql
```

**For decks** (the Presentation tab, January 2027), run once on any database made before 2 January 2027,
before the code that has decks is merged:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2027-01-02-deck.sql
```

The 8 December upgrade, if it is still owed, is the same command with `db/rooms-2026-12-08-decks.sql`.
It adds updates, Yes / No answers, per-room labels and deck settings, and
renames the Brand identity phases to the plain names unless you had already
changed them. Running it a second time stops at the first column that already
exists; nothing is harmed.

## 3. Your Are.na token (for private moodboards)

1. Are.na → **Settings** → **Applications** / developer access → create a
   personal access token.
2. Pages project → **Settings** → **Variables and Secrets** → **Add** →
   type **Secret**, name `ARENA_TOKEN`, paste the token.

Without it, rooms still work; the moodboard just stays empty.

### Permanent client links (ROOMS_LINK_SECRET)

Add a second **Secret**, name `ROOMS_LINK_SECRET`, value a long random string
(e.g. `openssl rand -base64 48`), and run
`db/rooms-2026-12-10-stable-links.sql` once. Each person's link is then the
same every time you press Copy link, on any device. **New link** (People)
replaces it. Changing the secret changes every link. Without the secret,
Copy link has to make a new link each time and asks first.

## 4. Lock the admin side to your login (Cloudflare Access)

The Studio Rooms tool (stage 2) talks to `/api/rooms-admin/...`. Cloudflare
Access makes sure only you can.

1. Dashboard → **Zero Trust** → **Access** → **Applications** → **Add an
   application** → **Self-hosted**.
2. Domain: `rumeaudesign.co`, path `api/rooms-admin`. (Add the preview domain
   as a second destination if you use rooms there.)
3. Policy: **Allow**, include **Emails** → your email only.
4. Under **Advanced settings** → **CORS**: allow origin
   `https://rumeau-design-co.sanity.studio` (and `http://localhost:3333` if
   you run Studio locally), allow credentials, allow methods
   GET, POST, PATCH, PUT, DELETE, OPTIONS. Under **Cookie settings** set
   **SameSite** to **None**. Also turn on **Bypass options requests to
   origin**: without it Cloudflare answers the browser's pre-flight check
   itself with no CORS headers, reading rooms works but every write (making a
   room) bounces to "Sign in to use Rooms".
5. Save, then copy the application's **Audience (AUD) tag**.
6. Pages project → **Variables and Secrets** → add:
   - `ACCESS_AUD` = the AUD tag
   - `ACCESS_TEAM_DOMAIN` = your team domain, e.g. `yourteam.cloudflareaccess.com`
     (Zero Trust → Settings → Custom pages shows it)

### Lock the admin to your email (ROOMS_ADMIN_EMAIL)

Optional second lock. Add a **Secret** (or variable) `ROOMS_ADMIN_EMAIL` with your login email. The admin side then
refuses any other Access login, even if the Access policy is widened later. Case doesn't matter.

### Safer uploads (run BEFORE deploying the upload safety code)

Uploads can be retried without making duplicates, numbers are set aside for a batch, and a sketch can be in the room before its full original has arrived. Run this once on an existing database, and only then deploy:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-17-upload-safety.sql
```

(Running it twice fails on the first line; that failure is harmless.)

### Contract signed (run BEFORE deploying the contract state code)

A client sees "Review and sign" and then "Signed" once you tap Mark signed. Run this once on an existing database, and only then deploy:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-17-contract-signed.sql
```

### Kits (run BEFORE deploying the kits screen)

New room offers Pitch and Weekly next to your other templates. This only adds two rows, so it is safe to run twice:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-17-kits.sql
```

### Cadence (run BEFORE deploying the cadence code)

Each room can have "update every N days". Rooms that are due or overdue rise to the top of the list. Run this once on an existing database, and only then deploy:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-17-cadence.sql
```

(Or paste `ALTER TABLE rooms ADD COLUMN cadence_days INTEGER;` into the D1 console. Running it twice fails; that failure is harmless.)

### "Email me my link" for clients

A client who opens their room somewhere new (another device, Gmail's built-in browser) used to hit a dead end. Now
the page asks for their email and sends their link again. It needs `ROOMS_LINK_SECRET` (above) and the email settings
in step 5, and it only emails the address you entered under **People** for that person, at most once an hour and three times a day (and 20 a day across all rooms), so nobody can use the page to spam a client. The reply is the same whether or not the address matched. Run this once on an existing database:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-15-link-email.sql
```

(Dashboard console: `ALTER TABLE room_people ADD COLUMN link_emailed_at TEXT;`.) Give each person an email when you
add them; without one there is nothing to send to.

## 5. Email

Room notifications use the contact form's settings (`RESEND_API_KEY`,
`CONTACT_NOTIFY_EMAIL`, `CONTACT_FROM_EMAIL`). Nothing new to add.

**If you ran either file before 9 December 2026** (before the one update
screen), run this upgrade once too:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-09-one-screen.sql
```

It gives each update its own mood board and turns any "before signing" (pitch)
room into an ordinary active room. A second run stops at the first column that
already exists; nothing is harmed.

**If you ran `db/rooms-2026-12-09-one-screen.sql` before the sketch numbers
change** (10 December 2026 and earlier), run this one once as well:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-09-sketch-numbers.sql
```

It lets sketches count 1, 2, 3 on their own, with Looms, mood-board pictures
and final files numbered from 1001. Items already in a room keep their
numbers. In the dashboard console, paste just
`ALTER TABLE rooms ADD COLUMN next_other_number INTEGER NOT NULL DEFAULT 1001;`

**Scope, weeks and links** (the migration for the paste-in and timeline). Run
once, after the sketch numbers one, before using the new fields in production:

```
npx wrangler d1 execute rdc-enquiries --remote --file=db/rooms-2026-12-09-scope-timeline.sql
```

It adds a start date and a payment link to each room, a contract link to each
person, and planned weeks plus a one-line "what happens" to each stage. A
second run stops at the first column that already exists; nothing is harmed.
In the dashboard console, run the six `ALTER TABLE` lines from the file one at
a time.

## The Studio must be deployed too

The Rooms screen lives in the Sanity Studio. After merging, from the `studio/`
folder:

```
npx sanity deploy
```

## How a room works now

Open a room and you land on its draft update (or the newest one). One screen:
Stage, your words, Loom, sketches, mood board, questions (For you), then Files
and More folded away. The preview on the right is the client's page: click a
page in the rail to select it, drag a box or an edge to change it. **Send to
client** is the only way anything reaches them; the first Send asks who it's
for and shows their link once. The room's link and **Copy link** sit at the
top. Answers that came by text or email go in **What they said** in the bar at
the bottom, with People, Room details, Words and look, and Close / turn off.

**Scope, weeks and links.** In Room details, **Paste scope from contract** reads
the scope section of your contract and proposes the room's scope fields and
stages; you edit them, then press **Use this**. Prices, fees and royalty lines
are left out and shown only in that review. Set **Project starts** and give each
stage its weeks, and the room's menu shows numbered weeks with real dates, the
current week marked, and stages running past (or finishing ahead of) the plan
drawn as they actually went. **Payment link** shows as a Pay button for
everyone in the room. A **Contract link** (under People) is for one person
only: paste the Adobe Sign link you would email that signer; nobody else in the
room sees it. None of this reaches a client until the room's first update is
sent.

## The site must be published to production

Merging to `main` only updates the preview site. `rumeaudesign.co` (and so
`/api/rooms-admin`) changes only when Actions -> **Deploy to production** is
run with **publish** ticked. Variables added in step 4 apply from that run on.
A second run started while one is going cancels the first.

**On a phone, use https://rumeaudesign.co/rooms-admin/** (bookmark it, or add it to the Home Screen). It is the same Rooms
tool as the Studio's Rooms tab, served from the site itself. Inside the Studio, iPhone browsers refuse to send the Access
cookie across sites (sanity.studio to rumeaudesign.co), so Rooms asks you to sign in forever; on the site's own address
the cookie is first-party and works. The page holds nothing private (Access still locks `/api/rooms-admin`). It is built
into `public/rooms-admin/` by `node scripts/build-rooms-admin.mjs` and committed: rebuild after changing the Rooms tool.
No Access setup needed (the Access application covers `api/rooms-admin`, not this page).

Studio's **Sign in** button goes through `/api/rooms-admin/signed-in`, which Access protects like the rest, and
then returns you to the Rooms screen. Nothing to set up.

## Check it worked

After a deploy, open `https://rumeaudesign.co/api/rooms-admin/rooms` in your
browser: Access should ask you to sign in, then show `[]`. A private window
that isn't signed in should never get past Access.
