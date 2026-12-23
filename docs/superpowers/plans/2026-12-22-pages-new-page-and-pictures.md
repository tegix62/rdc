# Pages: a new page, and pictures already uploaded

Parts 1 to 4 are built and in main. Spec: `docs/superpowers/specs/2026-12-21-pages-builder-design.md`.

## Why

Chris wants to build the rest of the site himself, in Pages. Today he cannot: Pages only opens documents that exist, the
site has no way to show a page nobody wrote a file for, and a picture can only be uploaded, never picked again.

## What is true today (checked 22 Dec)

- Every page has its own file in `src/pages`. There is no file that shows any other page: a new `page` document would
  be a 404 on the site.
- `/ms-paint` is a 404 on purpose (Chris had it removed; see the comment in `sitemap.xml.ts`), but its document is still
  published. It must stay a 404.
- These pages do not draw blocks: home, blog, contact, image-license-info, privacy-policy. Pages opens them as if they did, so a block added there saves and never shows. About, collage, merchfolio, portfolio and
  video do draw them.
- 397 pictures are uploaded.

## Tasks

1. **The site shows any page at its address.** `src/pages/[slug].astro`, for every published `page` document with an
   address that has no file of its own, drawn as `video.astro` draws its page (heading, body, `SectionsOrLayout`), title
   and description included, no "coming soon" line. One shared list of taken addresses (`src/lib/pageAddresses.ts`):
   every top-level file and folder in `src/pages`, `public` and `functions` (portfolio, work, blog, for, api, img and so on),
   plus `ms-paint`. A script check compares the list with those folders, so a new file cannot be forgotten. A document
   at a taken address is skipped, never an error: one bad document must not stop the whole site building. New pages
   join `sitemap.xml.ts`.
2. **A plus beside Work, Pages and Blog in the page list.** It opens an empty case study (`pageType: 'Case Study'`),
   page or post on the canvas, Page settings open, the cursor in Title. Nothing is saved until something is typed or
   added, so a plus pressed by mistake leaves nothing behind. The address follows the title, as it does now. A new case
   study goes last in Work (`orderRank` after the last one, made the way `@sanity/orderable-document-list` makes it).
   Works on a phone too, 44px to tap.
3. **Publish waits for a title and a free address.** Studio's publish operation does not check these itself. Publish is
   off while the title or address is empty, or the address is taken (task 1's list, or another document of the same type).
   Page settings opens when Publish is pressed in that state, with the box that needs changing outlined in the alert red.
   No new sentence on screen.
4. **Pages that do not draw blocks open in Structure.** Clicking home, blog, contact, image-license-info or
   privacy-policy in the page list opens its form, so nobody adds a block that never shows. ms-paint leaves the list.
   (Turning Home, About and Portfolio into blocks is a later plan.)
5. **Pick a picture already uploaded.** Wherever Pages asks for a picture (an empty picture, Change image, Change poster;
   case studies, pages and posts), it shows the uploaded pictures, newest first, in the same place and size as Page
   settings (full screen on a phone). The first square is a plus: it uploads, as today. One plain search box finds by
   file name and alt text. Small versions only (`?w=240`), loaded as they scroll into view. Picking one writes the
   reference in one patch, and Undo takes it back. Dropping a file still works.
   **Never offer a sketch or anything from a client room:** leave out every picture used by a document whose category is
   Sketch, and check how Rooms stores its pictures (`studio/tools/rooms/`, `functions/`) before writing the query. A
   client must only ever get the watermarked copy, and a public page would show the original.

## Rules

- `deal.ts`, `dealForPost.ts`, `lattices.ts`, `rng.ts` do not change. Goldens are never re-recorded.
- Look rules from CLAUDE.md. Plain inputs on narrow screens. No new words on screen beyond a plain label for the search
  box. No hover-only controls.
- Saved layouts hold no picture references.
- Never write to the live dataset: tests use the stubbed Sanity. Do not merge, deploy or open a pull request.

## Done (send all of it)

1. `test-pages-tool.mjs` checks for each of tasks 2 to 5, at 1440x900 and at 390x844 with touch, including: a plus
   pressed and left writes nothing; Publish off for each reason; a Sketch's picture is not offered; one patch per pick.
2. A test for task 1 with made-up documents: a normal page builds, a page at `/portfolio` is skipped, `ms-paint` is
   still a 404, a page with no blocks builds, and a case study with only a title builds (no picture, no category).
   Then a full site build, with every existing page's HTML identical to main's (ignoring `/_astro/` names).
3. Goldens and every test touched pass; `npx sanity build` in `studio/` succeeds. Run independent tests side by side.
4. Screenshots at 1440x900 and 390x844: the list with its pluses, a new page, the uploaded pictures.
5. A list of anything not done.
