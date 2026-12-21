/*
  THE TOP BAR, decided as data so scripts/test-studio-lib.mjs can check it.

  Six tools (Pages, 21 Dec; Rooms joined with client rooms stage 2), in the order Chris reaches for them, under names that say what
  they do. Vision (a developer's query console), Fonts (a deep setting,
  now inside Site settings) and Layouts (its grids are in the Layout view) are dropped even if something registers them.
  Rendered by components/NavToolMenu.tsx.
*/

export const TOOL_ORDER = ['structure', 'pages', 'rooms', 'presentation', 'alt-text', 'bulk-sketches']

// 'layouts': the Layouts tool joined the Layout view (20 Dec). It stays registered so its address still opens.
const DROPPED = new Set(['vision', 'fonts', 'layouts'])

const TITLES: Record<string, string> = {
  presentation: 'Click to edit',
  'bulk-sketches': 'Sketches',
  'alt-text': 'Alt text',
}

export function arrangeTools<T extends {name: string; title: string}>(tools: T[], missingAlt: number | null): T[] {
  const rank = (t: T) => {
    const i = TOOL_ORDER.indexOf(t.name)
    return i < 0 ? TOOL_ORDER.length : i
  }
  return tools
    .filter((t) => !DROPPED.has(t.name))
    .map((t, i) => ({t, i}))
    .sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i)
    .map(({t}) => {
      let title = TITLES[t.name] ?? t.title
      if (t.name === 'alt-text' && missingAlt) title = `${title} · ${missingAlt}`
      return {...t, title}
    })
}
