# Gerstner's Capital grid and Fleckhaus's Twen: research notes

Research for the layout tool's lattices. Status: notes, not part of the approved spec. Where a
source is secondary, it says so.

## Gerstner's grid for Capital (primary text read)

Source: Karl Gerstner, "Programme as Grid" (1967), in *Designing Programmes*, read as a six-page
course excerpt (Graphic Design Theory, pp. 60-61 of that reader). Quotes are from it.

- He calls it the **"mobile grid"**, "the grid for the periodical Capital" (1962-63).
- "The basic unit is 10 points; the size of the basic typeface including the lead." One unit is
  one line of type with its leading.
- "The text and picture area are divided at the same time into one, two, three, four, five, and
  six columns." Six column grids lie on top of each other.
- "There are 58 units along the whole width." The 58 is the width in units, not a count of fields.
  It works because "there are always two units between the columns", and 58 divides cleanly for
  every count with that gap:

  | columns | arithmetic (units) | column width |
  |---|---|---|
  | 1 | 58 | 58 |
  | 2 | 2 x 28 + 2 | 28 |
  | 3 | 3 x 18 + 2 x 2 | 18 |
  | 4 | 4 x 13 + 3 x 2 | 13 |
  | 5 | 5 x 10 + 4 x 2 | 10 |
  | 6 | 6 x 8 + 5 x 2 | 8 |

  I checked each row; all sum to 58.
- "The grid looks complicated to anyone not knowing the key. For the initiate it is easy to use and
  (almost) inexhaustible as a programme." And the aim: "the maximum of constants with the greatest
  possible variability."
- ms-studio.net (a 2018 note, author not named on the page) says only: 58 modules, "a combination of five smaller grids",
  with a Figma re-creation. "58 modules" there is a loose reading of the 58 units. The "five smaller
  grids" count is that author's; Gerstner's text names six column counts (1 to 6), of which the
  1-column layer adds no inner lines.

### The vertical side (quote pasted by Chris, source not given)

"The smallest unit in Gerstner's grid, or matrix as he called it, is 10pt, the baseline to baseline
measurement of the text. The main area for text and images is a square, with an area above for
titles and running heads. The cleverness lies in the subdivision of the square into 58 equal units
in both directions. If all intercolumn spaces are two units, then a two-, three-, four-, five-, or
six-column structure is possible without any leftover units."

So the text and picture area is a **58 x 58 unit square** (580 pt), the same divisions run down as
across, and titles and running heads live in a separate area above it. A field is therefore square,
and a picture spanning equal numbers of columns and rows is a square. Chris also attached a Figma
mockup (the one ms-studio links to): four square blocks with cross-shaped channel grids and a finer
strip at the right, with five squares of different sizes shown fitting its fields.

### What the squares in the diagram are

All the column edges of the layers 2 to 6 drawn together. Edge positions (in units from the left):
0, 8, 10, 12, 13, 15, 18, 20, 22, 24, 28, 30, 34, 36, 38, 40, 43, 45, 46, 48, 50, 58 (22 lines).
The thick crosses are the 2-unit gutters where several layers' gaps fall near each other (the centre
gap at 28-30 is shared by the 2, 4 and 6 column layers). The big squares are fields where a column of
one layer meets the matching rows. The diagram Chris attached has the same construction: the column
lines I read off it by eye (as fractions of the width: .148, .239, .328, .434, .506, .605, .713,
.808, .869) land on the centres of these gutter pairs when scaled to 58 units. I cannot confirm the
page is Gerstner's: the text on it (page 59, a Hopkins-era book) introduces the Capital grid
in its last sentence, so the figure may be drawn for the Twen grid. The construction matches.

## Fleckhaus and Twen (secondary only)

readymag.com (the page Chris linked) returns 403 to scripted requests, so I did not read it. From
search summaries and AGI's page (not primary sources):
- A **12-column grid** is the commonly cited basis, "manipulated into pages with four text columns
  each"; layouts "confine images to the grid" and use white (or black) space for drama.
- Scale contrast is the signature: huge headlines (Fleckhaus: a short word with letters "30
  centimeters high" has "extraordinarily dramatic impact"), tight crops, graphic numerals.
- Will Hopkins, his assistant, later modified the Twen grid at Look with "less emphasis on the
  horizontal divisions" (text on Chris's page).
- Better source for close analysis: Koetzle and Wolff, *Fleckhaus: Deutschlands erster Art
  Director* (1997).

## What this means for the tool

- The tool's "lattice is a stack of layers" is Gerstner's grid exactly. The Channels lattice should be
  built from this definition (58 units, 2-unit gutters, layers of 2 to 6 columns), not eyeballed.
- The dealer should have each box pick a layer and a span of that layer's columns, instead of
  picking any two lines from the union. That is how the grid keeps one measure per box and still
  gives 22 edges of variety.
- The text area is a 58 x 58 square; titles and running heads sit above it. The baseline unit is the line (10 pt in the original); gutters are two lines. Our trial uses
  16 px lines, so a 2-unit gutter is 32 px at that scale, not 12.

## Gerstner on a web page (22 Dec 2026)

His square is a fixed page; ours scrolls and changes width. What carries over, and how it is built:

- Across: 58 units of the measure, so every column width keeps its proportion at any size. A piece takes a run of columns
  of one set (`spansOf`), never a start from one set and an end from another.
- Down: one unit is one line of text (24px), as his unit was. The square is 58 lines, two lines of gap, and again. It is
  exactly square at about 1440px, 14% taller than wide at 1280, 15% wider than tall from about 1660 up.
- Pictures and words start at the top of a field (`lineShifts(..., true)` in `src/lib/layout/tops.ts`, the same code for the
  site and the Pages tool). Buttons and players stay on the text lines, close under what they follow.
- What does not: pictures keep their own shape, so bottoms fall where they fall; phones keep one column.
