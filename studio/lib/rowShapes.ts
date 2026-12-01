/*
  A media row's slot shapes, as Studio offers them (the Slot shape field in
  schemaTypes/caseStudySections.ts, and the row editor's chips). The value is
  a CSS aspect-ratio; the site reads it as --cell-ar.

  `short` is the chip label in the row editor; `title` is the field's own
  wording, which explains each shape and is checked for by
  scripts/verify-studio-deploy.mjs - keep those strings.
*/
export const SLOT_SHAPES: Array<{title: string; value: string}> = [
    {title: 'Automatic - the shape of the widest image in this row', value: 'auto'},
    {title: 'Wide (2:1)', value: '2 / 1'},
    {title: 'Landscape (3:2)', value: '3 / 2'},
    /*
      5:4 and 2:3 were added when the house shapes were settled: a pair
      fills the measure from 1.16:1 up, so 5:4 is the most portrait
      landscape that still fills one, and 4:5 is the same rectangle
      turned for a row of three. 2:3 is there for a row of four, and
      because it is what a 35mm frame and most poster stock already are.
    */
    {title: 'Portrait-ish landscape (5:4) - the house pair shape', value: '5 / 4'},
    {title: 'Square (1:1)', value: '1 / 1'},
    {title: 'Tall (4:5) - the house shape for a row of three', value: '4 / 5'},
    {title: 'Taller (2:3)', value: '2 / 3'},
    /*
      Phone video, exactly. Added because it is the shape Chris shoots
      most and the list could not say it: his Two Point Oh clips are
      9:16, the tallest slot on offer was 2:3, and the gap between them
      is the matting he was looking at.
    */
    {title: 'Phone video (9:16)', value: '9 / 16'},
]

export const SLOT_SHORT: Record<string, string> = {
  auto: 'Auto',
  '2 / 1': '2:1',
  '3 / 2': '3:2',
  '5 / 4': '5:4',
  '1 / 1': '1:1',
  '4 / 5': '4:5',
  '2 / 3': '2:3',
  '9 / 16': '9:16',
}

/** The number a slot value stands for ("4 / 5" -> 0.8); null for auto. */
export function slotRatio(value: string | undefined): number | null {
  const m = /^\s*([\d.]+)\s*\/\s*([\d.]+)\s*$/.exec(value ?? '')
  return m ? Number(m[1]) / Number(m[2]) : null
}
