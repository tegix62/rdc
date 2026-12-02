import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {useRouter} from 'sanity/router'
import {usePaneRouter} from 'sanity/structure'
import {addSummary, duplicateSlugs, matchPieces, mergeDrafts, slugify, sortPieces, titleFromFilename, type Piece} from '../../lib/pieces'
import {PiecesView} from './PiecesView'

/*
  THE PIECES PANE (Studio stage 3): data and actions around PiecesView.

  Reads pieces with drafts included (an unpublished piece shows, as its
  draft), and reads again when any piece changes. Tapping a tile opens that
  piece beside the gallery, through Structure's own ChildLink.

  "+ New piece", or dropping pictures on the pane, makes a DRAFT piece per
  picture: the picture as Main image, a title and address from the filename,
  filed as a piece. Nothing is published; the first new one opens so Chris
  can pick its category and brand.
*/
const FILTER = '_type == "caseStudy" && pageType != "Case Study" && !(category == "Sketch")'
const QUERY = `*[${FILTER}]{_id, title, "slug": slug.current, category, assetType, "brand": parentBrand->title, "image": coalesce(mainImage, thumbnail), _updatedAt, _createdAt}`
const VIEW_KEY = 'rdc.pieces.view'
const SORT_KEY = 'rdc.pieces.sort'

const readView = (): 'gallery' | 'list' => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'gallery'
  } catch {
    return 'gallery'
  }
}
const readSort = () => {
  try {
    return localStorage.getItem(SORT_KEY) || 'az'
  } catch {
    return 'az'
  }
}
const uuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)

export function PiecesPane() {
  const base = useClient({apiVersion: '2024-01-01'})
  const client = useMemo(() => base.withConfig({perspective: 'drafts'}), [base])
  const {projectId, dataset} = base.config()
  const {ChildLink} = usePaneRouter()
  const {navigateIntent} = useRouter()
  const [rows, setRows] = useState<Piece[]>([])
  const [view, setView] = useState<'gallery' | 'list'>(readView)
  const [category, setCategory] = useState<string | undefined>()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<string>(readSort)
  const [status, setStatus] = useState('')
  const picker = useRef<HTMLInputElement>(null)

  /*
    A failed read says so, rather than showing an empty gallery that invites
    adding pieces that already exist (stage 3 review). Only the latest read
    lands, so a slow older one cannot overwrite a newer result.
  */
  const latest = useRef(0)
  const load = useCallback(() => {
    const n = ++latest.current
    return client
      .fetch<Piece[]>(QUERY)
      .then((r) => {
        if (n !== latest.current) return
        setRows(mergeDrafts(r))
        setStatus((s) => (s.startsWith('Could not load') ? '' : s))
      })
      .catch((e) => n === latest.current && setStatus(`Could not load pieces: ${e instanceof Error ? e.message : String(e)}. Reload to try again.`))
  }, [client])
  useEffect(() => {
    load()
    let timer: number | undefined
    const sub = base.listen(`*[${FILTER}]`, {}, {visibility: 'query', includeResult: false}).subscribe(() => {
      window.clearTimeout(timer)
      timer = window.setTimeout(load, 500)
    })
    return () => {
      window.clearTimeout(timer)
      sub.unsubscribe()
    }
  }, [base, load])

  const shown = useMemo(() => sortPieces(matchPieces(rows, {category, query}), sort), [rows, category, query, sort])
  const dupes = useMemo(() => duplicateSlugs(rows), [rows])

  const chooseView = (v: 'gallery' | 'list') => {
    setView(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      // Private window: the choice lasts this visit.
    }
  }

  const busy = useRef(false)
  const chooseSort = (v: string) => {
    setSort(v)
    try {
      localStorage.setItem(SORT_KEY, v)
    } catch {
      // Private window: the choice lasts this visit.
    }
  }

  const addFiles = async (files: File[]) => {
    if (busy.current) return
    busy.current = true
    let first: string | null = null
    let added = 0
    let failed: {name: string; error: string} | null = null
    for (let k = 0; k < files.length; k++) {
      const file = files[k]
      setStatus(`Adding ${k + 1} of ${files.length}…`)
      try {
        const asset = await base.assets.upload('image', file, {filename: file.name})
        const title = titleFromFilename(file.name) || 'Untitled piece'
        const id = uuid()
        await base.create({
          _id: `drafts.${id}`,
          _type: 'caseStudy',
          pageType: 'Grid Item',
          title,
          slug: {_type: 'slug', current: slugify(title)},
          mainImage: {_type: 'image', asset: {_type: 'reference', _ref: asset._id}},
        })
        first = first ?? id
        added++
      } catch (e) {
        failed = {name: file.name, error: e instanceof Error ? e.message : String(e)}
        break
      }
    }
    busy.current = false
    setStatus(addSummary({added, total: files.length, failed: failed?.name, error: failed?.error}))
    load()
    // Open the first new piece even if a later one failed.
    if (first) navigateIntent('edit', {id: first, type: 'caseStudy'})
  }

  return (
    <>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.currentTarget.files ?? [])]
          e.currentTarget.value = ''
          if (files.length) addFiles(files)
        }}
      />
      <PiecesView
        pieces={shown}
        view={view}
        category={category}
        query={query}
        sort={sort}
        dupes={dupes}
        projectId={projectId ?? ''}
        dataset={dataset ?? ''}
        status={status}
        renderLink={(piece, children) => (
          <ChildLink childId={piece._id} childParameters={{type: 'caseStudy'}}>
            {children}
          </ChildLink>
        )}
        onView={chooseView}
        onCategory={setCategory}
        onQuery={setQuery}
        onSort={chooseSort}
        onNew={() => picker.current?.click()}
        onFiles={addFiles}
      />
    </>
  )
}
