# D10: the rest of the typing on the page in Rooms

Why: words are typed on the page; a few things could only be changed in the form beside it, or not at all. Chris approved
these picks on 31 Dec from mock-ups.

- Button words and each block's headings are typed where they stand. Wording with a number in it stays in the form.
- "Links" is the Review and Refer lines. Links inside paragraphs are not part of this.
- A question is typed until the update is sent or answered, then locked (`PATCH /notes/:id`).
- A final file's name is typed; the ending it came with stays (`PATCH /items/:id`).
- An update can have its own cover title (the cover block's `heading`). Empty: the company or stage, as dealt. The next
  update, the room's usual order and template setups do not take it.

Approaches for the cover title: its own words per update (picked); typing renames the company everywhere, sent updates
too (rejected); leave it untypable (rejected). No database change: it is kept with the update's blocks.

Not covered: Change and "You said" lines, "Tell me" and the referral form's words. A question and a file name change at
once and are not part of Undo.
