# The Studio in four tabs: Pages, Pieces, Rooms, Site

Chris approved the order below on 25 Dec 2026. The aim, in Chris's words: stop the "leapfrog effect where only parts of my
site are finished or unified and other parts are severely underdeveloped". Structure is the older version of Pages and is
retired at the end. Nothing new starts until the current step works on phone and computer, and the old version of a thing is
removed in the same step that replaces it.

## The order (approved)

1. **Finish Pages.** The top of case studies; then the four form-only pages (Blog, Contact, Privacy, Image License:
   `FORM_ONLY` in `studio/tools/pages/PageList.tsx`); then reorder, duplicate, delete, unpublish.
2. **Pieces.** One wall of single pictures: Pieces / Sketches / Needs alt text, and by project. Opens on Pieces, sketches only
   when picked. Drop files to add, click to edit. Alt text stops being a tab: it is written wherever a picture is selected.
   Case studies are not in it. In Pages, adding a picture to a case study shows that project's pieces first.
3. **Site.** Settings, header and footer links (fixed in code today), fonts, contact form wording. Drop settings nothing reads.
4. **Retire Structure and "Click to edit".** Four tabs; a plain form stays one link away for odd cases.
5. **One look at the end** through every page and tool on phone and computer: buttons, spacing, speed (22 font files load first).

## Done, on the branch and preview, not merged

- A post's Description in Page settings is saved as `metaDescription`, the name the blog reads.
- A blog category has a page, and a place in the sitemap, only while it has a post.

## Proposed, not approved, not built

**Rules for the UI, first.** They are scattered today (CLAUDE.md under Rooms, `studio/tools/look.ts`, the "One set of parts"
table in the 2026-12-18 spec, old specs, chats). Two things: one page of rules every session must read, with the scattered copies
pointing to it; and one page that shows every shared part (button, icon, bar, list, field) in each state, computer and phone,
drawn from the live code. The site's `/style-guide` shows only the site, and still lists a gray for text.

**The top of a case study** (`studio-four-tabs/case-study-top-computer.webp`, `case-study-top-phone.webp`; the script that drew
them is beside them, for reference). Drawn as the site draws it, blue band and project color included:

- Opening picture or video: click it; the bar changes the picture, changes to a video, crops to a band or shows it whole.
- Headline, summary, result and credits are typed where they stand; Bold, Italic, Link in the summary and credits.
- Logo: click to change or remove.
- A new case study shows icons, not words, where things go. Visitors never see the empty spots.
- Page settings gets Client, Color and Password, and loses the main image, which is changed on the page.
- On a phone the same, with the bar along the bottom.

Fields: `headline`, `summary` (a string on some, rich text on others), `resultStat`, `clientLogo`, `client`, `creditsText`,
`mainImage`, `heroVideo`, `heroVideoSrc`, `heroVideoPlayback`, `heroFit`, `accentColor`, `accessPassword`. Not placed yet:
`oneLineSummary`, `filmEmbed`. The site draws them in `src/pages/work/[slug].astro`.

**Known:** the case study password is readable in the page's code and the work loads behind the box. Carry it over as it is; a
real lock is its own job.
