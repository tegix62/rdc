# Using the Studio: what gets in the way

Chris's own experience (1 Jan), with what is behind each point and what to do about it. Checked against `main` at
bfb549b8. Nothing was clicked or tried in a browser for this page: causes are from reading the code.

**How known:** *found* = the code that does it was read. *likely* = fits the code, needs trying. *not looked into*.

## 1. Size and getting around

The biggest complaint: everything is too large to work with.

| What Chris runs into | Behind it | Change | How known |
|---|---|---|---|
| The main view is so zoomed in that moving a block means drag, let go, scroll, drag again. Everything feels like it needs a screen 1.5 to 2 times bigger. | Pages has two sizes only: full size, or the whole page shrunk to fit, and **nothing can be edited when shrunk**. | A few steps in between (for example 100, 75, 50%), editable at every one, remembered. Start here. | found |
| (same) | The page should scroll by itself while a block is held near the top or bottom. The code does this within 56px of the edge, but Chris is not getting it. | Try it by hand; a wider zone, faster near the edge. | likely |
| Rooms is hard to move around in for the same reason. | Not looked into. | Same sizes as Pages, one shared control. | not looked into |
| After changing the grid, the block being worked on is out of view. | Changing the grid does not move the view. | Keep the picked block where it was on screen. | found |
| Going to another tab and back to Pages starts over. | The open page is kept in the address only, and the top tab goes to the bare address. The scroll position is not kept. Pieces also opens fresh every time. | Each tab remembers what was open and where. | found |

## 2. The sidebar and Page settings

| What Chris runs into | Behind it | Change | How known |
|---|---|---|---|
| With the sidebar open, the page cannot be scrolled. | The list sits on an invisible sheet over the whole page. The sheet takes the scroll. | The list takes only its own width. | found |
| The sidebar covers part of the page. | Same: it lies over the page, not beside it. | On a computer, the page moves over to make room. | found |
| No way to Page settings that Chris can see. | Pressing the page's name in the top bar opens it. Nothing shows that it can be pressed. | A settings icon in the top bar. | found |

## 3. Blocks and grids

| What Chris runs into | Behind it | Change | How known |
|---|---|---|---|
| A block slides past another far too easily, ends up below it, is hard to put back, and leaves a big gap. | A block that lands on others pushes them down. Dragging it back later does not bring them back up. | A drop needs a clearer move before blocks change places; pushed blocks close up again when there is room. Until then, **Undo** should put it back. | found |
| A text box stretched to full width on Six stops partway. | Text is capped at 672px, as the live site draws it. The box can be wider than the words. | Chris decides: the box stops where the words stop, or wide text is allowed. | found (cap), likely (that this is what was seen) |
| Tufte is lopsided and cannot be flipped. | Saved layouts already have a "mirror" switch that the post drawing reads. No button sets it, and pages would need it connected. | A mirror button for lopsided grids. Show pictures first. | found |
| On a computer, editing the phone view shows a row that should scroll sideways, but it will not. | The row's scroll bar is hidden, and a mouse drag picks pictures up instead of scrolling. A trackpad may work. | Arrows on the row, or drag on its empty space. | likely |

## 4. Pieces and Sketches

| What Chris runs into | Behind it | Change | How known |
|---|---|---|---|
| Easy to replace a picture by accident: press a piece, press its picture in the panel, and the picture list opens. | The whole picture in the panel is the "Change the picture" button. Its label only shows as a browser tooltip. | On hover, say "Replace picture" over it, or make replacing its own small button. | found |
| Needs better filtering, sorting and grouping, above all for Sketches. | There is a project filter and a search. Nothing sorts or groups. | Sort (date, name, project), group by project, and for Sketches group by project by default, with "all" as the other choice. | found |
| Sketches should open smaller. | Every tile is one size. | A size control, Sketches starting small. | found |

## 5. Other

| What Chris runs into | Behind it | Change | How known |
|---|---|---|---|
| "If I touch the Portfolio page, will it break the whole grid?" | The tiles are not part of that page: they come from Pieces. In Pages they are a still picture. Blocks added to the page are its own. | Say so on the page, or nothing. | found (not tried) |
| The phone view of Portfolio puts minus and plus on what looks like an extra row. | The styles intend one row for Shuffle, minus, plus and Archive. | Take a picture at 390 wide and fix. | not looked into |
| Not clear what the Site tab is for. | It holds what belongs to the whole site: header and footer, the contact form, how the site looks in search and when shared, client results, fonts. | A clearer name, or headings that say it at a glance. | found |
| The Rooms login is clunky and annoying. | Rooms is behind a Cloudflare sign-in, separate from the Studio's own. | Look at a longer session first (a Cloudflare setting), then whether the Studio's sign-in could serve. Do not weaken it: it guards client work. | found (the sign-in), not looked into (the fix) |
| "Rooms may be switched to Presentation." | On `main` the tab is still called Rooms. | Nothing here. | found |

## Unifying (from the review of 1 Jan)

- Make a red check block a merge (G5 in `refactoring.md`). Still off.
- One list of text sizes, with a check, as colors now have.
- The website gets its own short rules page, sharing colors and fonts.
- Not about the editor but more urgent: lock the weekly content backup (`refactoring.md`, Backups).

## Order

1. Sidebar scroll and the settings icon (small, felt daily).
2. Replace-picture guard (small, prevents damage).
3. Editor sizes (the biggest relief). Pictures first.
4. Blocks pushing each other.
5. Keep your place between tabs and after a grid change.
6. Pieces and Sketches sorting, grouping and size. Pictures first.
7. Mirrored grids, wide text, Site tab name, Rooms login, Portfolio phone buttons.

Items that change how something looks: Chris sees pictures before it is built (`ui-rules.md`).
