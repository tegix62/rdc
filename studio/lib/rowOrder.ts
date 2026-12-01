/*
  Reordering a media row's items (Studio stage 2, components/rowEditor/).

  By _key, always: a drag that started on one render and ends on another
  must move the item Chris grabbed, not whatever now sits at its old index.
  Both return a new array; the caller writes it with set() on `items`.
*/
export function moveByKey<T extends {_key: string}>(items: T[], key: string, to: number): T[] {
  const from = items.findIndex((i) => i._key === key)
  const next = items.slice()
  if (from < 0) return next
  const [item] = next.splice(from, 1)
  const at = Math.max(0, Math.min(next.length, to))
  next.splice(at, 0, item)
  return next
}

export function moveStep<T extends {_key: string}>(items: T[], key: string, delta: -1 | 1): T[] {
  const from = items.findIndex((i) => i._key === key)
  if (from < 0) return items.slice()
  const to = from + delta
  if (to < 0 || to >= items.length) return items.slice()
  return moveByKey(items, key, to)
}

/*
  The row an item belongs to: its path minus ['items', {_key}]. Opening that
  path closes the item's editor and returns to the row (components/rowEditor/
  RowItemInput.tsx, the Back to row button).
*/
export function rowPathOf(path: Array<string | number | {_key: string}>): Array<string | number | {_key: string}> | null {
  const n = path.length
  if (n < 2 || path[n - 2] !== 'items') return null
  const last = path[n - 1]
  return typeof last === 'object' && last && '_key' in last ? path.slice(0, -2) : null
}

/*
  The settings the row editor's chips replace, so the form under it leaves
  them out. NOT the items: Sanity draws an item's editor from the items list,
  so that field stays in the form and is only hidden (HiddenItemsField).
  Leaving it out made items impossible to open - Chris found it on the trial.
*/
export const ROW_SETTINGS_REPLACED = new Set(['rowLayout', 'cellShape', 'panel'])

/* The same limit as the items field's own validation (caseStudySections.ts). */
export const MAX_ROW_ITEMS = 4
