/*
  ALT TEXT, as data: what the Pieces tool's "Needs alt text" lists (tools/PiecesTool.tsx).

  Alt text is written on the ASSET, once per picture, not once per place it appears: the site reads it as the fallback
  everywhere (src/lib/assetText.ts), so a picture used three times cannot end up with three descriptions.

  "Needs alt text" is a picture in use (by more than a sketch: no visitor meets those) whose asset has none, most used first: a photograph on three pages is three pages
  improved by one sentence, so stopping part way still describes the ones seen most. `references()` does the counting in
  GROQ, so a use nested deep inside sections[].items[].videoPoster is counted without anyone naming that path.
*/
export type Asset = {
  _id: string
  originalFilename?: string
  altText?: string
  /* every document that uses it, drafts and published copies both */
  usedBy?: {_id: string; title?: string}[]
}

export const needsAlt = (a: {altText?: string}) => !a.altText?.trim()

export const IN_USE_QUERY = `*[_type == "sanity.imageAsset" && count(*[references(^._id) && category != "Sketch"]) > 0]{
  _id, originalFilename, altText,
  "usedBy": *[references(^._id)]{_id, title}
}`

/** The documents that use a picture, each once (a draft and its published copy are one), by id and name. */
export function usersOf(a: Asset): {id: string; title: string}[] {
  const by = new Map<string, string>()
  for (const u of a.usedBy ?? []) {
    if (u._id.startsWith('versions.')) continue
    const id = u._id.replace(/^drafts\./, '')
    if (!by.has(id) || u._id.startsWith('drafts.')) by.set(id, u.title ?? '')
  }
  return [...by].map(([id, title]) => ({id, title}))
}

export const mostUsedFirst = (assets: Asset[]): Asset[] =>
  assets.slice().sort((a, b) => usersOf(b).length - usersOf(a).length || (a.originalFilename ?? '').localeCompare(b.originalFilename ?? ''))

/* A filename is not a description, but it says which picture this is. */
export function readableName(a: Asset): string {
  const raw = a.originalFilename ?? a._id
  let name = raw
  try { name = decodeURIComponent(raw) } catch { /* a % that is only a % */ }
  return name
    .replace(/\.[a-z0-9]+$/i, '')
    // Webflow's exported filenames carry a hash prefix on nearly every file.
    .replace(/^[0-9a-f]{16,}_/i, '')
    .replace(/^[0-9a-f]{16,}_/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()
}
