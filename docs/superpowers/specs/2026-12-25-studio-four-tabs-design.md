# The Studio in four tabs: Pages, Pieces, Rooms, Site

Chris approved the order below on 25 Dec 2026. The aim, in Chris's words: stop the "leapfrog effect where only parts of my
site are finished or unified and other parts are severely underdeveloped". Structure is the older version of Pages and is
retired at the end. Nothing new starts until the current step works on phone and computer, and the old version of a thing is
removed in the same step that replaces it.

## The order (approved)

1. **Finish Pages.** The top of case studies; then the four form-only pages (Blog, Contact, Privacy, Image License); then
   reorder, duplicate, delete, unpublish.
2. **Pieces.** One wall of single pictures: Pieces / Sketches / Needs alt text, and by project. Opens on Pieces, sketches only
   when picked. Drop files to add, click to edit. Alt text stops being a tab: it is written wherever a picture is selected.
   Case studies are not in it. In Pages, adding a picture to a case study shows that project's pieces first.
3. **Site.** Settings, header and footer links (fixed in code today), fonts, contact form wording. Drop settings nothing reads.
4. **Retire Structure and "Click to edit".** Four tabs; a plain form stays one link away for odd cases.
5. **One look at the end** through every page and tool on phone and computer: buttons, spacing, speed (22 font files load first).

## Done, on the branch and preview, not merged

- A post's Description in Page settings is saved as `metaDescription`, the name the blog reads.
- A blog category has a page, and a place in the sitemap, only while it has a post.
- **Rules for the UI** (Chris approved 25 Dec): `docs/ui-rules.md`, which every session reads, and `/parts/`, every shared part in
  every state, drawn from the live code (`scripts/build-parts.mjs`, checked by `scripts/test-parts.mjs`). `/parts/` has no sign-in; it
  is not linked and search engines are told not to list it.
- **The top of a case study** (Chris approved 25 Dec, as in `studio-four-tabs/case-study-top-computer.webp` and
  `case-study-top-phone.webp`), in `studio/tools/pages/CaseTop.tsx`:
  - Opening picture or video: the bar changes the picture, makes it a video, crops it to a band or shows it whole.
  - Headline, summary, result and credits are typed where they stand; Bold, Italic, Link in the summary and credits.
  - Logo: click to change or remove. A new case study shows icons where things go; visitors never see the empty spots.
  - A headline typed there changes the page's heading, not the case study's name. On a new one with no name it gives it its name
    and address.
  - Page settings has Client, Color and Password, and no main image. The project's color is behind the page.
  - On a phone the same, with the bar along the bottom.
- Words in a light gray or dark box have the box's own color on the site; they took the project's, white on light gray.

- **Blog, Contact, Privacy and Image License are pieces** (`src/lib/builder/fixedPage.ts`, `src/components/PageWhole.astro`). Opening
  one writes nothing; its old words become pieces with the first change, and the site draws the pieces once that is published.
  Blog's posts are a piece of its own that can be moved, not removed. Every heading, the page's first too, is typed where it stands.
  Contact is only seen by visitors once the Tally link in Site Settings (`contactUrl`) is emptied. After Contact is published from
  Pages, the heading and intro in the contactForm document are read by nothing: step 3 drops them.
- **A page as a whole** (`studio/tools/pages/wholePage.ts`): Work is put in order by dragging in the list (on the site at once, as
  Structure's list did); Page settings has Duplicate, Unpublish, Delete. Undo and Redo work on the list. Home, About, Blog, Contact
  and the other pages with a file of their own have none of the three. A case study that pieces belong to is not deleted or
  unpublished, and says how many: Sanity refuses it.

Steps 1 and 2 are built.

- **Pieces** (`studio/tools/PiecesTool.tsx`, parts in `studio/tools/pieces/`, checked by `scripts/test-pieces-tool.mjs`): the wall,
  its panel, adding by drop, Publish. Structure's Pieces and Sketches lists and the Alt text and Sketches tabs are gone. Pages is the
  first tab. "Needs alt text" counts the pictures a visitor can meet: one only a sketch uses is left out.
- In Pages, changing a picture shows its alt text (written on the picture, at once, so it is the same everywhere; it is not a step of
  the page's Undo), and on a case study that project's pieces come first.
- Ready for step 3: the header's and footer's links and buttons are read from Site Settings (`src/lib/siteLinks.ts`), and the contact
  form's words are one list (`src/lib/contactCopy.ts`).

Fields: `headline`, `summary` (a string on some, rich text on others), `resultStat`, `clientLogo`, `client`, `creditsText`,
`mainImage`, `heroVideo`, `heroVideoSrc`, `heroVideoPlayback`, `heroFit`, `accentColor`, `accessPassword`. Not placed yet:
`oneLineSummary`, `filmEmbed`. The site draws them in `src/pages/work/[slug].astro`.

**Known:** the case study password is readable in the page's code and the work loads behind the box. Carry it over as it is; a
real lock is its own job.
