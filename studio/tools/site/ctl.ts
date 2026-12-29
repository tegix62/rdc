/*
  What every part of the Site tab works with: the two documents it holds, one change at a time on either, and what is
  picked. A change is a function of the document as it is at that moment; null changes nothing.
*/
export type Doc = Record<string, any> & {_id: string; _type: string}
/** 's' is Site Settings, 'f' the contactForm document */
export type Which = 's' | 'f'
export type Fields = Record<string, any>
export type Picked = {list: string; key: string} | null
/** a published page, case study or post: the header's and footer's links can go to it */
export type PageRow = {_type: string; title?: string; pageType?: string; category?: string; slug: string}

export type Ctl = {
  s: Doc
  f: Doc
  change: (which: Which, fn: (doc: Doc) => Fields | null) => void
  narrow: boolean
  /** a picture by its asset, at a width */
  src: (ref: unknown, w: number) => string | null
  picked: Picked
  pick: (next: Picked) => void
  /** the bar at the bottom of a phone */
  slot: HTMLElement | null
  /** opens the pictures for a field of Site Settings */
  choose: (field: string) => void
  pages: PageRow[]
}

export const newKey = () => Math.random().toString(36).slice(2, 10)

/** One field, saved as typed; emptied, it goes, and the site's own words come back. */
export const setField = (ctl: Ctl, which: Which, field: string, value: string) =>
  ctl.change(which, (d) => ((d[field] ?? '') === value ? null : {[field]: value || undefined}))

/** A list of Site Settings as it is now: its own, or `first` until it is changed. */
export const listOf = (doc: Doc, field: string, first: any[] = []): any[] => (Array.isArray(doc[field]) ? doc[field] : first)

/** A change to a list writes the whole list. */
export const setList = (ctl: Ctl, field: string, first: any[], next: (list: any[]) => any[] | null) =>
  ctl.change('s', (d) => { const list = next(listOf(d, field, first)); return list ? {[field]: list} : null })

/** Add one at the end of a list and pick it; gives its key, so it can be typed in. */
export const addItem = (ctl: Ctl, field: string, first: any[], item: Fields): string => {
  const _key = newKey()
  setList(ctl, field, first, (now) => [...now, {_key, ...item}])
  ctl.pick({list: field, key: _key})
  return _key
}

/** The case studies, by title. */
export const caseStudies = (pages: PageRow[]): PageRow[] =>
  pages.filter((p) => p._type === 'caseStudy' && p.pageType === 'Case Study').sort((a, b) => (a.title ?? '').localeCompare(b.title ?? ''))

export const setItem = (ctl: Ctl, field: string, first: any[], key: string, fields: Fields) =>
  setList(ctl, field, first, (list) => {
    const old = list.find((i) => i._key === key)
    return !old || Object.keys(fields).every((k) => (old[k] ?? '') === (fields[k] ?? '')) ? null : list.map((i) => (i._key === key ? {...i, ...fields} : i))
  })
