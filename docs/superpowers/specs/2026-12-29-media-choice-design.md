# One Media choice in the Pages tool

**Why (my reading; Chris approved the design):** not having to decide "image or video" before picking the file.

**What.** The plus menu has **Media** in place of Image and Video, on pages, case studies and posts. It opens the picture
panel (`pages/Pictures.tsx`), which for a box in a media row also:
- takes a video file from the upload square, or one dropped on the box, sent to the video store with the Studio sign-in;
- has a line for a YouTube or Vimeo link (or a video file's address).
A photo goes in as before. A video turns that box's item into a video. Posts can now get video this way.

**Not doing.** No list of past videos (they are not in Sanity). No change to the header picture, a video's poster, the
case study's opening (it has its own video button), the forms, or Rooms. Stored content keeps the same types.

**Constraints.** 95 MB limit. One upload function for the forms' field and the panel (one set of parts). A failure is
said once. A video that arrives after the page is left goes to its own page, as pictures do.

**Approaches.** (1) The panel takes both: one step, chosen. (2) A Media button that drops an empty box with two buttons:
less to build, one more step every time.
