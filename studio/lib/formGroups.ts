/*
  Which tab to reopen when the selected one disappears.

  caseStudy hides tabs by Page Type (Page and Tile & details for a project,
  Piece for anything else). Change Page Type while on a tab that the new type
  hides, and Sanity keeps that tab "selected" though it is gone: no tab is
  highlighted and no fields show. The visible groups arrive in schema order,
  so the first is Page for a project and Piece for a piece.
*/
export function groupToReopen(groups: Array<{name: string; selected?: boolean}>): string | null {
  if (groups.length === 0 || groups.some((g) => g.selected)) return null
  return groups[0].name
}
