/*
  The Work block: the Homepage picks (Studio's settings), as many as fill one row of four on a computer. A pick set as a
  hero tile takes two of the four. Used by the site (Sections.astro) and by Pages, so both show the same ones.
*/
export const WORK_COLUMNS = 4
export const WORK_GAP = 8 // .peek__grid
export const WORK_HEAD = 38 // .peek__head: its line and the space under it
export const WORK_HEADING = 'Recent work'

export function workRow<T extends {heroTile?: unknown}>(items: T[]): T[] {
  let left = WORK_COLUMNS
  return (Array.isArray(items) ? items : []).filter((item) => {
    const takes = item?.heroTile ? 2 : 1
    if (!item || takes > left) return false
    left -= takes
    return true
  })
}

/** The block's height at this width: squares under its heading, four across or two on a phone. */
export const workHeight = (width: number, columns = WORK_COLUMNS): number =>
  Math.round(WORK_HEAD + (WORK_COLUMNS / columns) * ((width - (columns - 1) * WORK_GAP) / columns) + (WORK_COLUMNS / columns - 1) * WORK_GAP)
