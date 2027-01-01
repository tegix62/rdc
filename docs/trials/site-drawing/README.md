# Trial: Pages drawn by the site's own code (2 Jan)

Question: can Pages show the site's own drawing of a page, with picking, typing and dragging on top, as Rooms' preview does?
**Yes for pages, case studies and laid-out posts. Home's field of work needs more.** Not merged; nothing here is used.

How: esbuild turns `SectionsOrLayout.astro`, `LayoutPost.astro` and what they use into one browser file (541 KB) and Astro's
container draws them in the browser. `demo.ts` lays the result in a frame and picks, types and drags on it.

What was checked, on published content, in Chromium, against a local build:

- Collage, Video, three case studies and one laid-out post, 1440 and 390 wide: every element within 1px of the built page.
  The one difference is the line under a phone strip, which the page's script sets afterwards.
- A redraw takes 2 to 5 ms, the first about 0.2 to 0.5 s.
- Case study, 1440 and 390: typing in place, a piece dragged past the next (redrawn while dragging), Undo of both. No errors.
- Post, 1440: typing and Undo. Nothing was dragged on the post.

Not solved:

- On the post, the boxes below moved 48px when typing stopped: box heights come from the amount of text. Needs a redraw as you type.
- Home: 1.3 s a redraw (it reads Sanity 45 times, so the data must be kept), and its field is laid out by its page script.
- Not tried: a finger, the grid lines, empty spots and pluses, Mosaic, Gather, Work and the contact form, Edge to edge, Safari.
- Astro calls its container experimental, so an Astro update may break it. A test that compares the two would catch that.

Found on the way: Pages today is not quite the site. On Adelante at 1440 the pictures have the same proportions but are drawn
at 93% (618 against 664px), and the space between rows is 52 to 70px against 24 to 47px on the site.

Files: `build.mjs` makes the drawing, `cmp.mjs` and `cmp2.mjs` compare, `build2.mjs` and `try.mjs` try the editing, `now.mjs`
measures today's Pages. Paths point at a scratch folder; change `S` at the top.
