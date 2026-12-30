/*
  THE TOP BAR, decided as data so scripts/test-studio-lib.mjs can check it.

  Four tabs, in the order Chris reaches for them (Chris, 25 Dec). Structure (Sanity's own forms) is still registered, because
  Edit in Pages and Pieces opens a form there; it is not in the bar. Vision, Fonts and Layouts are dropped even if something
  registers them. Rendered by components/NavToolMenu.tsx.
*/

export const TOOL_ORDER = ['pages', 'pieces', 'rooms', 'site']

// 'layouts': the Layouts tool is gone (Pages part 3); no document used a grid of Chris's own.
const DROPPED = new Set(['structure', 'vision', 'fonts', 'layouts'])

export function arrangeTools<T extends {name: string; title: string}>(tools: T[]): T[] {
  const rank = (t: T) => {
    const i = TOOL_ORDER.indexOf(t.name)
    return i < 0 ? TOOL_ORDER.length : i
  }
  return tools
    .filter((t) => !DROPPED.has(t.name))
    .map((t, i) => ({t, i}))
    .sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i)
    .map(({t}) => t)
}

/*
  NO OLD CREATE BUTTONS. "+ Create" and the forms lists' own plus made a document in Sanity's plain form; pages, posts,
  case studies and pieces are made with the plus in Pages and Pieces. A field inside a form (`document`) is left as it was.
*/
export const newDocumentChoices = <T>(choices: T[], {creationContext}: {creationContext: {type: string}}): T[] =>
  creationContext.type === 'document' ? choices : []
