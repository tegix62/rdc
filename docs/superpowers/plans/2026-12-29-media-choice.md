# Media choice: plan

Spec: `docs/superpowers/specs/2026-12-29-media-choice-design.md`. Done in one session, test-first.

1. `studio/lib/uploadVideo.ts`: `uploadVideo(file, token, onProgress?) => Promise<url>`, rejects with the words to show
   (not set up, over 95 MB, signed out, the server's error). `VideoUpload.tsx` uses it.
2. `src/lib/layout/pageBody.ts`: `toVideo(item, address)`: a media row's image item becomes a `mediaVideo` with the same key
   and place; YouTube/Vimeo to `url`, else `videoSrc`; the picture and its crop go.
3. `pages/Pictures.tsx`: optional `onVideo(address: Promise<string> | string)`; with it, the upload square takes video files
   and a link line shows. `pages/AddSheet.tsx`: the `image` choice reads Media; `video` leaves the menu.
4. `PagesTool.tsx` / `PageCanvas.tsx` / `PostCanvas.tsx`: pass `onVideo` for media row boxes; a dropped video file on a box too.

Tests (in `scripts/test-pages-tool.mjs`): menu has Media and no Video; a video file picked in the panel becomes a video
item with one patch and sends the token; a pasted YouTube link does; a post too; a failed upload says why and changes
nothing; a video arriving after the page is left goes to its own page.
