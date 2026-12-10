/*
  Layouts: count the pieces, pick a lattice, deal a wall, keep what you like.

  An exploration instrument. The wall is seeded chance over the lattice and
  the counts; nothing here scores or ranks a layout. Placeholder content only
  (plan 1): a kept layout is saved as a `layout` document holding its box
  list, and the save refuses anything that looks like an asset reference,
  because this dataset is public.

  Plain elements, not @sanity/ui: square edges, 1px rules, solid ink and
  flat grey, no transparency.

  Runs as the person signed in to Studio - no token.
*/
import {useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState} from 'react'
import type {PointerEvent as RPointerEvent} from 'react'
import type {CSSProperties} from 'react'
import {useClient} from 'sanity'
import {currentLayout, dealWall, initialState, reduce, rerollLayout, removeBox, addPiece, withView, latticeOf, layoutLattice, keptLayout, dealFrame} from '../lib/layoutsModel'
import type {ViewKey} from '../lib/layoutsModel'
import {BUILT_IN, LATTICES, buildLattice, cleanLatticeSpec} from '../../src/lib/layout/lattices'
import {calibrate, fitBaselines, placeBaselineGuides} from '../../src/lib/layout/baseline'
import {LatticeEditor} from './LatticeEditor'
import {Cell, PAPER, btn, label, row} from './ui'
import {Choice, Stepper} from './ControlStrip'
import {SET_MODES} from '../../src/lib/layout/sets'
import type {SetMode} from '../../src/lib/layout/sets'
import {FRAME_W, SCREEN_FORMATS} from '../../src/lib/layout/formats'
import type {ScreenFormat} from '../../src/lib/layout/formats'
import {measureFromDom} from '../lib/measureDom'
import {needsConfirm} from '../lib/postLayoutOps'
import {INK, GREY, OWN_PLACEHOLDER, TYPE_ROLES, cleanOwnStyles, cleanTypeStyle, renderLayout, typeStyles} from '../../src/lib/layout/render'
import type {TypeStyle, TypeStyles} from '../../src/lib/layout/render'
import {parseLayout, serializeLayout} from '../../src/lib/layout/spec'
import {layoutToCss} from '../../src/lib/layout/exportCss'
import {layoutToPostBody} from '../../src/lib/layout/toPost'
import {moveBox, resizeBox, resizeCorner} from '../../src/lib/layout/edit'
import type {Corner, Edge} from '../../src/lib/layout/edit'
import type {Kind, LatticeSpec, Layout, Measure, TextAmount} from '../../src/lib/layout/types'

const WALL_COUNT = 12
const THUMB_W = 172

const KINDS: {kind: Kind; label: string}[] = [
  {kind: 'head', label: 'Header'},
  {kind: 'text', label: 'Text'},
  {kind: 'image', label: 'Image'},
  {kind: 'video', label: 'Video'},
  {kind: 'sketches', label: 'Sketches'},
]
const AMOUNTS: {id: TextAmount; label: string}[] = [
  {id: 'little', label: 'Little'},
  {id: 'some', label: 'Some'},
  {id: 'lots', label: 'Lots'},
]
const VIEWS: {key: ViewKey; label: string}[] = [
  {key: 'baseline', label: 'Baseline'},
  {key: 'columns', label: 'Columns'},
  {key: 'values', label: 'Values'},
  {key: 'mirror', label: 'Mirror'},
  {key: 'flip', label: 'Flip'},
]



const OWN_KEY = 'rdc.layouts.ownType'
const DEFAULT_KEY = 'rdc.layouts.defaultLattice'
const loadDefault = (): string | null => { try { return localStorage.getItem(DEFAULT_KEY) } catch { return null } }
const loadOwn = (): TypeStyles => {
  try { return cleanOwnStyles(JSON.parse(localStorage.getItem(OWN_KEY) ?? 'null')) } catch { return cleanOwnStyles(null) }
}

function Thumb({layout, selected, onClick}: {layout: Layout; selected: boolean; onClick: () => void}) {
  const lat = layoutLattice(layout)
  const k = THUMB_W / ((lat.widthUnits + 2) * lat.unitPx)
  const html = useMemo(() => renderLayout(layout, lat, {types: typeStyles('site'), vals: true}), [layout, lat])
  const m = lat.unitPx * k // the page margin, one unit
  const h = layout.heightUnits * lat.unitPx * k + 2 * m
  return (
    <div
      onClick={onClick}
      style={{breakInside: 'avoid', width: THUMB_W, height: h, overflow: 'hidden', cursor: 'pointer', boxSizing: 'border-box',
        border: `1px solid ${selected ? INK : GREY}`, background: PAPER}}
    >
      <div style={{transform: `scale(${k})`, transformOrigin: '0 0', width: lat.widthUnits * lat.unitPx, margin: m / k}} dangerouslySetInnerHTML={{__html: html}} />
    </div>
  )
}

function LayoutsTool() {
  const client = useClient({apiVersion: '2024-01-01'})
  const [s, dispatch] = useReducer(reduce, undefined, initialState)
  const [ownType, setOwnType] = useState<Record<number, boolean>>({})
  const [ownStyles, setOwnStyles] = useState<TypeStyles>(loadOwn)
  const [typeOpen, setTypeOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [posts, setPosts] = useState<{id: string; title: string}[] | null>(null) // Use on post: the list, while open
  const setStyle = (role: keyof TypeStyles, field: keyof TypeStyle, raw: string | boolean) => {
    const next = {...ownStyles, [role]: cleanTypeStyle({...ownStyles[role], [field]: raw}, OWN_PLACEHOLDER[role])}
    setOwnStyles(next)
    try { localStorage.setItem(OWN_KEY, JSON.stringify(next)) } catch { /* private mode: it lasts this visit */ }
  }
  const resetStyles = () => {
    setOwnStyles(cleanOwnStyles(null))
    try { localStorage.removeItem(OWN_KEY) } catch { /* nothing to remove */ }
  }
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const pane = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [ref, setRef] = useState<string | null>(null) // a picture from this computer, shown in this tab only; never saved or sent
  const [refOn, setRefOn] = useState(false)

  const [latOpen, setLatOpen] = useState(false)
  const [defaultId, setDefaultId] = useState<string | null>(loadDefault)
  const opened = useRef(false)
  const makeDefault = () => {
    setDefaultId(s.lattice)
    try { localStorage.setItem(DEFAULT_KEY, s.lattice) } catch { /* it lasts this visit */ }
  }
  const current = currentLayout(s)
  const lattice = current ? layoutLattice(current) : latticeOf(s, s.lattice) // the frame being worked on has its own lattice
  const mainLattice = latticeOf(s, s.lattice)
  const frames = s.frames[s.selected] ?? []
  const widths = [mainLattice, ...frames.map((f) => layoutLattice(f))].map((l) => l.widthUnits * l.unitPx)
  const [scrub, setScrub] = useState<number | null>(null) // a viewport width, px, to see which frame applies
  /* the frame that applies at a viewport width: the widest one that fits, else the narrowest */
  const frameAt = (px: number) => {
    let best = -1
    widths.forEach((w, i) => { if (w <= px && (best < 0 || w > widths[best])) best = i })
    if (best >= 0) return best
    return widths.indexOf(Math.min(...widths))
  }
  const [sel, setSel] = useState<number | null>(null)
  const sketchBox = sel !== null && current?.boxes[sel]?.kind === 'sketches' ? current.boxes[sel] : null
  const drag = useRef<{mode: 'move' | Edge | Corner; x: number; y: number; base: Layout; index: number; wall: number; moved: boolean} | null>(null)
  const offsetRef = useRef<{key: string; offset: number} | null>(null)
  const sx = s.view.mirror ? -1 : 1 // a mirrored view reads the pointer backwards
  const sy = s.view.flip ? -1 : 1
  const source = ownType[s.selected] ? 'own' : 'site'
  const types = typeStyles(source, ownStyles)
  const ownKey = JSON.stringify(ownStyles)

  const deal = () => {
    const m = measureFromDom(lattice.unitPx, typeStyles('site'))
    let wall: Layout[]
    try {
      wall = dealWall(s, m, Math.floor(Math.random() * 1e9), WALL_COUNT)
    } finally {
      ;(m as Measure & {dispose?: () => void}).dispose?.()
    }
    setOwnType({})
    dispatch({type: 'deal', wall})
  }

  useEffect(() => () => { if (ref) URL.revokeObjectURL(ref) }, [ref])
  const pickRef = (f: File | undefined) => {
    if (!f) return
    setRef(URL.createObjectURL(f))
    setRefOn(true)
  }

  const addFrame = (id: string) => {
    const lat = [...BUILT_IN.map((k) => LATTICES[k]), ...Object.values(s.custom)].find((l) => l.id === id)
    if (!lat) return
    const m = measureFromDom(lat.unitPx, typeStyles('site'))
    try {
      const f = dealFrame(s, lat, m, Math.floor(Math.random() * 1e9))
      if (f) { dispatch({type: 'addFrame', layout: f}); setSel(null) }
    } finally {
      ;(m as Measure & {dispose?: () => void}).dispose?.()
    }
  }

  const reroll = () => {
    const m = measureFromDom(lattice.unitPx, typeStyles('site'))
    try {
      const next = rerollLayout(s, m, Math.floor(Math.random() * 1e9))
      if (next) { dispatch({type: 'setEdit', index: s.selected, layout: next}); setSel(null) }
    } finally {
      ;(m as Measure & {dispose?: () => void}).dispose?.()
    }
  }

  const add = (kind: 'head' | 'text' | 'image' | 'video' | 'sketches') => {
    if (!current) return
    const m = measureFromDom(lattice.unitPx, typeStyles('site'))
    try {
      const next = addPiece(current, kind, m, s.amount, Math.floor(Math.random() * 1e9))
      if (next) { dispatch({type: 'setEdit', index: s.selected, layout: next}); setSel(null); setNote('') }
      else setNote(kind === 'sketches' ? 'A layout holds one sketches box, and there has to be room for it.' : 'No room in the header strip.')
    } finally {
      ;(m as Measure & {dispose?: () => void}).dispose?.()
    }
  }
  const remove = () => {
    if (!current || sel === null) return
    dispatch({type: 'setEdit', index: s.selected, layout: removeBox(current, sel)})
    setSel(null)
  }

  const html = useMemo(
    () => current && renderLayout(current, lattice, {types, vals: s.view.values, guides: s.view.columns, baseline: s.view.baseline, mirror: s.view.mirror, flip: s.view.flip}),
    [current, lattice, types, s.view],
  )

  /* After the fonts are in, put every first baseline on the grid. */
  useLayoutEffect(() => {
    const el = pane.current
    if (!el || !html) return
    let live = true
    const fit = (offset: number) => {
      if (!pane.current) return
      fitBaselines(pane.current, lattice.unitPx, offset, 1)
      placeBaselineGuides(pane.current, lattice.unitPx, offset)
    }
    /* once measured, fit at once so type does not jump while a box is dragged */
    const key = `${lattice.id}:${source}:${source === 'own' ? ownKey : ''}`
    if (offsetRef.current && offsetRef.current.key === key) fit(offsetRef.current.offset)
    document.fonts.ready.then(() => {
      if (!live || !pane.current) return
      const offset = calibrate(pane.current, lattice.unitPx)
      offsetRef.current = {key, offset}
      fit(offset)
    })
    return () => { live = false }
  }, [html, lattice.unitPx, s.view.values, source, ownKey])

  useEffect(() => { setNote(''); setSel(null); setScrub(null) }, [s.selected, s.wall])

  /* Lattices Chris built come back when the tool opens; one that no longer checks is skipped. */
  useEffect(() => {
    let live = true
    client
      .fetch<{_id: string; spec?: string}[]>('*[_type == "latticeDef" && !(_id in path("drafts.**"))] | order(_createdAt asc){_id, spec}')
      .then((rows) => {
        if (!live) return
        const out = []
        for (const r of rows ?? []) {
          try { out.push(buildLattice(cleanLatticeSpec({...JSON.parse(r.spec ?? ''), id: r._id}))) } catch { /* skip */ }
        }
        dispatch({type: 'setCustom', lattices: out})
        if (!opened.current) {
          opened.current = true
          const d = loadDefault()
          if (d && (LATTICES[d] || out.some((l) => l.id === d))) dispatch({type: 'setLattice', id: d})
        }
      })
      .catch(() => undefined)
    return () => { live = false }
  }, [client])

  const saveLattice = async (spec: LatticeSpec, existing: boolean) => {
    const doc = {name: spec.name, spec: JSON.stringify(spec)}
    if (existing) await client.patch(spec.id).set(doc).commit()
    else await client.create({_id: spec.id, _type: 'latticeDef', ...doc})
    const list = Object.values(s.custom).filter((l) => l.id !== spec.id)
    dispatch({type: 'setCustom', lattices: [...list, buildLattice(spec)]})
  }
  const deleteLattice = async (id: string) => {
    await client.delete(id)
    dispatch({type: 'setCustom', lattices: Object.values(s.custom).filter((l) => l.id !== id)})
  }

  /* Kept layouts come back when the tool opens; one that no longer parses is skipped. */
  useEffect(() => {
    let live = true
    client
      .fetch<{_id: string; spec?: string}[]>('*[_type == "layout" && !(_id in path("drafts.**"))] | order(_createdAt asc){_id, spec}')
      .then((rows) => {
        if (!live) return
        const layouts: Layout[] = []
        const ids: string[] = []
        for (const r of rows ?? []) {
          try { layouts.push(parseLayout(r.spec ?? '')); ids.push(r._id) } catch { /* skip */ }
        }
        dispatch({type: 'loadKept', layouts, ids})
      })
      .catch(() => undefined)
    return () => { live = false }
  }, [client])

  const begin = (e: RPointerEvent, index: number, mode: 'move' | Edge | Corner) => {
    if (!current) return
    e.preventDefault()
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    setSel(index)
    drag.current = {mode, x: e.clientX, y: e.clientY, base: current, index, wall: s.selected, moved: false}
  }
  const dragTo = (e: RPointerEvent) => {
    const d = drag.current
    if (!d) return
    e.stopPropagation()
    if (e.buttons === 0) { drag.current = null; return } // the button went up somewhere we did not hear it
    const px = Math.hypot(e.clientX - d.x, e.clientY - d.y)
    if (!d.moved && px < 3) return // a click is not a drag
    d.moved = true
    const u = lattice.unitPx
    const dx = (sx * (e.clientX - d.x)) / u
    const dy = (sy * (e.clientY - d.y)) / u
    const opts = {free: s.free}
    const next =
      d.mode === 'move' ? moveBox(d.base, lattice, d.index, dx, dy, opts)
      : d.mode === 'left' || d.mode === 'right' ? resizeBox(d.base, lattice, d.index, d.mode, dx, opts)
      : d.mode === 'top' || d.mode === 'bottom' ? resizeBox(d.base, lattice, d.index, d.mode, dy, opts)
      : resizeCorner(d.base, lattice, d.index, d.mode, dx, dy, opts)
    if (next !== d.base) dispatch({type: 'setEdit', index: d.wall, layout: next})
  }
  const endDrag = (e?: RPointerEvent) => { e?.stopPropagation(); drag.current = null }

  const openedFrom = s.openedFrom[s.selected]
  const keep = async (asNew = false) => {
    if (!current || saving) return
    setSaving(true)
    try {
      const spec = serializeLayout(withView(keptLayout(s) ?? current, s.view))
      const id = openedFrom !== undefined ? s.keptIds[openedFrom] : ''
      if (openedFrom !== undefined && id && !asNew) {
        await client.patch(id).set({spec, latticeId: current.latticeId}).commit()
        dispatch({type: 'replaceKept', index: openedFrom})
      } else {
        const doc = await client.create({_type: 'layout', title: `${mainLattice.name} ${(keptLayout(s) ?? current).seed}`, latticeId: (keptLayout(s) ?? current).latticeId, spec})
        dispatch({type: 'keep', id: doc._id})
      }
      setNote('Kept.')
    } catch (e) {
      setNote(`Not saved: ${(e as Error).message}`)
    }
    setSaving(false)
  }

  const unkeep = async (i: number) => {
    const id = s.keptIds[i]
    try {
      if (id) await client.delete(id)
      dispatch({type: 'unkeep', index: i})
    } catch (e) {
      setNote(`Not removed: ${(e as Error).message}`)
    }
  }

  const body = types.body
  return (
    <div style={{padding: 16, color: INK, font: '12px/18px sans-serif', maxWidth: 1200}}>
      <div style={row}>
        <span style={label}>Pieces</span>
        <button style={{...btn(), marginRight: 14}} onClick={() => { dispatch({type: 'setInventory', inventory: {head: 1, text: 3, image: 6, video: 1, sketches: 0}}); dispatch({type: 'setLattice', id: 'room'}) }}>Room set</button>
        <button style={{...btn(), marginRight: 14}} onClick={() => { dispatch({type: 'setInventory', inventory: {head: 1, text: 4, image: 5, video: 0, sketches: 0}}); dispatch({type: 'setLattice', id: 'post'}) }}>Post set</button>
        {KINDS.map(({kind, label: l}) => (
          <Stepper key={kind} label={l} value={s.inventory[kind]} onChange={(n) => dispatch({type: 'step', kind, delta: n - s.inventory[kind]})} />
        ))}
      </div>
      <div style={row}>
        <span style={label}>Lattice</span>
        {[...BUILT_IN.map((id) => LATTICES[id]), ...Object.values(s.custom)].map((l) => (
          <button key={l.id} data-lattice={l.id} style={btn(s.lattice === l.id)} onClick={() => dispatch({type: 'setLattice', id: l.id})}>{l.name}</button>
        ))}
        <button style={{...btn(defaultId === s.lattice), marginLeft: 8}} onClick={makeDefault}>Default</button>
        <button style={btn(latOpen)} onClick={() => setLatOpen(!latOpen)}>Lattices</button>
        <span style={{...label, marginLeft: 24, width: 80}}>Text amount</span>
        {AMOUNTS.map((a) => (
          <button key={a.id} style={btn(s.amount === a.id)} onClick={() => dispatch({type: 'setAmount', amount: a.id})}>{a.label}</button>
        ))}
        <span style={{...label, marginLeft: 24, width: 44}}>Loose</span>
        <input type="range" min={0} max={100} value={Math.round(s.loose * 100)} onChange={(e) => dispatch({type: 'setLoose', value: Number(e.target.value) / 100})} />
        <span style={{width: 28, marginLeft: 6}}>{Math.round(s.loose * 100)}</span>
        <button style={{...btn(true), marginLeft: 24}} onClick={deal}>Deal</button>
      </div>

      <div data-format-row style={row}>
        <span style={label}>Format</span>
        <Choice<string>
          value={current ? (current.format ?? 'any') : null}
          options={[...(Object.keys(SCREEN_FORMATS) as ScreenFormat[]).map((f) => ({id: f as string, label: SCREEN_FORMATS[f].label, title: `Draw for a ${SCREEN_FORMATS[f].label} screen`})), {id: 'any', label: 'Any', title: 'No screen shape'}]}
          disabled={!current || s.frame > 0}
          onChange={(f) => {
            if (!current) return
            const {format: _was, ...rest} = current
            dispatch({type: 'setEdit', index: s.selected, layout: f === 'any' ? (rest as Layout) : {...rest, format: f as ScreenFormat}})
          }}
        />
        <span style={{...label, marginLeft: 24, width: 44}}>Sets</span>
        <Choice<SetMode>
          value={sketchBox ? (sketchBox.set ?? 'grid') : null}
          options={SET_MODES}
          disabled={!sketchBox}
          onChange={(m) => {
            if (!current || sel === null) return
            const boxes = current.boxes.map((b, i) => {
              if (i !== sel) return b
              const {set: _was, ...rest} = b
              return m === 'grid' ? rest : {...rest, set: m}
            })
            dispatch({type: 'setEdit', index: s.selected, layout: {...current, boxes}})
          }}
        />
      </div>

      {latOpen && <LatticeEditor base={lattice} saved={Object.values(s.custom)} onSave={saveLattice} onDelete={deleteLattice} />}

      <div style={{display: 'flex', alignItems: 'flex-start'}}>
        <div style={{width: THUMB_W * 3, columnCount: 3, columnGap: 0, flex: 'none', marginRight: 16}}>
          {s.wall.map((l, i) => (
            <Thumb key={`${l.seed}-${i}`} layout={s.edits[i] ?? l} selected={i === s.selected} onClick={() => dispatch({type: 'select', index: i})} />
          ))}
          {s.wall.length === 0 && <div style={{border: `1px solid ${GREY}`, padding: 8, color: INK}}>Count the pieces, then Deal.</div>}
        </div>

        <div style={{flex: 'none'}}>
          {current ? (
            <>
              <div style={{...row, flexWrap: 'wrap', rowGap: 6, maxWidth: 640}}>
                {VIEWS.map((v) => (
                  <button key={v.key} style={btn(s.view[v.key])} onClick={() => dispatch({type: 'toggle', key: v.key})}>{v.label}</button>
                ))}
                <span style={{...label, marginLeft: 16, width: 32}}>Type</span>
                <button style={btn(source === 'site')} onClick={() => setOwnType({...ownType, [s.selected]: false})}>Site</button>
                <button style={btn(source === 'own')} onClick={() => setOwnType({...ownType, [s.selected]: true})}>Own</button>
                <button style={btn(typeOpen)} onClick={() => setTypeOpen(!typeOpen)}>Edit</button>
                <button disabled={sel === null} style={{...btn(sel !== null && !!current.boxes[sel]?.locked, sel === null), marginLeft: 16}} onClick={() => sel !== null && dispatch({type: 'toggleLock', box: sel})}>Lock</button>
                <button style={btn()} onClick={reroll}>Reroll</button>
                <span style={{...label, marginLeft: 16, width: 24}}>Add</span>
                {(['head', 'text', 'image', 'video', 'sketches'] as const).map((k) => (
                  <button key={k} data-add={k} style={btn()} onClick={() => add(k)}>{k === 'head' ? 'Header' : k[0].toUpperCase() + k.slice(1)}</button>
                ))}
                <button disabled={sel === null} style={{...btn(false, sel === null), marginLeft: 8}} onClick={remove}>Remove</button>
                <button style={{...btn(exportOpen), marginLeft: 16}} onClick={() => setExportOpen(!exportOpen)}>CSS</button>
                <button style={{...btn(), marginLeft: 8}} onClick={async () => {
                  const lay = withView(keptLayout(s) ?? current, s.view)
                  const id = `drafts.layout-post-${Date.now().toString(36)}`
                  await client.create({_id: id, _type: 'blogPost', title: 'Untitled post', body: layoutToPostBody(lay), layoutSpec: serializeLayout(lay)})
                  setNote('Draft post made: find "Untitled post" under Blog Posts.')
                }}>Make post draft</button>
                <button style={{...btn(posts !== null), marginLeft: 8}} onClick={async () => {
                  if (posts) return setPosts(null)
                  const all: {_id: string; title?: string}[] = await client.fetch(`*[_type == "blogPost"] | order(_updatedAt desc){_id, title}`)
                  const seen = new Set<string>()
                  setPosts(all.flatMap((d) => {
                    const id = d._id.replace(/^drafts\./, '')
                    if (seen.has(id)) return []
                    seen.add(id)
                    return [{id, title: d.title || 'Untitled post'}]
                  }))
                }}>Use on post</button>
                <button style={{...btn(refOn), marginLeft: 8}} onClick={() => (ref ? setRefOn(!refOn) : fileInput.current?.click())}>Reference</button>
                {ref && <button style={btn()} onClick={() => { setRef(null); setRefOn(false) }}>Clear</button>}
                <input ref={fileInput} type="file" accept="image/*" style={{display: 'none'}} onChange={(e) => { pickRef(e.target.files?.[0]); e.target.value = '' }} />
                <button style={{...btn(s.free), marginLeft: 16}} onClick={() => dispatch({type: 'toggleFree'})}>Free</button>
                <button disabled={s.frame > 0 || !s.edits[s.selected]} style={btn(false, s.frame > 0 || !s.edits[s.selected])} onClick={() => dispatch({type: 'resetEdit', index: s.selected})}>Reset</button>
                <button style={{...btn(true, saving), marginLeft: 16}} onClick={() => keep()}>Keep</button>
                {openedFrom !== undefined && s.keptIds[openedFrom] && <button style={btn(false, saving)} onClick={() => keep(true)}>Keep as new</button>}
                {note && <span style={{marginLeft: 8}}>{note}</span>}
              </div>
              <div data-frames style={{...row, flexWrap: 'wrap', rowGap: 6, maxWidth: 640}}>
                <span style={{...label, width: 48}}>Frames</span>
                {[mainLattice, ...frames.map((f) => layoutLattice(f))].map((l, i) => (
                  <button key={i} data-frame={i} style={btn(s.frame === i)} onClick={() => { dispatch({type: 'setFrame', frame: i}); setScrub(null); setSel(null) }}>{l.name} {l.widthUnits * l.unitPx}</button>
                ))}
                {frames.length > 0 && (
                  <span data-scrub style={{display: 'inline-flex', alignItems: 'center', marginLeft: 8}}>
                    <input type="range" min={100} max={widths[0]} step={10} value={scrub ?? widths[s.frame]}
                      onChange={(e) => { const px = Number(e.target.value); setScrub(px); const f = frameAt(px); if (f !== s.frame) { dispatch({type: 'setFrame', frame: f}); setSel(null) } }} />
                    <span style={{marginLeft: 6, minWidth: 40}}>{scrub ?? widths[s.frame]}</span>
                  </span>
                )}
                <select
                  value=""
                  onChange={(e) => e.target.value && addFrame(e.target.value)}
                  style={{border: `1px solid ${INK}`, borderRadius: 0, background: PAPER, color: INK, font: '12px/18px sans-serif', padding: '2px 4px', marginLeft: 8}}
                >
                  <option value="">Add frame</option>
                  {[...BUILT_IN.map((k) => LATTICES[k]), ...Object.values(s.custom)].map((l) => (
                    <option key={l.id} value={l.id}>{l.name} {l.widthUnits * l.unitPx}</option>
                  ))}
                </select>
                {s.frame > 0 && <button style={{...btn(), marginLeft: 8}} onClick={() => { dispatch({type: 'removeFrame'}); setSel(null) }}>Remove frame</button>}
              </div>
              {posts && (
                <div data-use-post style={{border: `1px solid ${INK}`, padding: 6, marginBottom: 8, maxWidth: 640, display: 'flex', flexWrap: 'wrap', gap: 4}}>
                  {posts.map((p) => (
                    <button key={p.id} style={btn()} onClick={async () => {
                      // The post's draft if it has one, else a draft made from the published post; the published post is never written.
                      const docs: any[] = await client.fetch(`*[_type == "blogPost" && _id in $ids]`, {ids: [`drafts.${p.id}`, p.id]})
                      const src = docs.find((d) => d._id.startsWith('drafts.')) ?? docs[0]
                      if (!src) return setNote('That post is gone.')
                      const lay = withView(keptLayout(s) ?? current, s.view)
                      // A layout arranged on the post itself (boxes moved, content pinned) is replaced only if he says so; pins go with it.
                      if (needsConfirm(src.layoutSpec, lay) && !window.confirm('This post\'s layout has been arranged. Replace it? Pins are dropped.')) { setPosts(null); return setNote('Left as it was.') }
                      const {_rev, _updatedAt, _createdAt, ...rest} = src
                      await client.createOrReplace({...rest, _id: `drafts.${p.id}`, layoutSpec: serializeLayout(lay)})
                      setPosts(null)
                      setNote(`Layout set on "${p.title}" (draft).`) // text the fit leaves alone is shared across its boxes on the page
                    }}>{p.title}</button>
                  ))}
                </div>
              )}
              {exportOpen && (
                <div data-export style={{border: `1px solid ${INK}`, padding: 6, marginBottom: 8, maxWidth: 640}}>
                  <div style={{marginBottom: 4}}>The layout and its frames as CSS grid: one column and one row per unit. Paste it into a stylesheet.</div>
                  <textarea readOnly value={layoutToCss(keptLayout(s) ?? current, layoutLattice)} rows={10} onFocus={(e) => e.target.select()}
                    style={{width: '100%', boxSizing: 'border-box', border: `1px solid ${INK}`, borderRadius: 0, font: '11px/15px monospace', color: INK, background: PAPER}} />
                </div>
              )}
              {typeOpen && (
                <div data-type-editor style={{border: `1px solid ${INK}`, padding: 6, marginBottom: 8, maxWidth: 640}}>
                  <div style={{display: 'flex', alignItems: 'center', marginBottom: 4}}>
                    <span style={{width: 72}} />
                    <span style={{width: 220}}>Family</span><span style={{width: 52}}>Size</span><span style={{width: 52}}>Leading</span><span style={{width: 52}}>Weight</span><span style={{width: 40}}>Caps</span><span style={{width: 52}}>Tracking</span>
                  </div>
                  {TYPE_ROLES.map((role) => (
                    <div key={role} style={{display: 'flex', alignItems: 'center', marginBottom: 4}}>
                      <span style={{width: 72}}>{role[0].toUpperCase() + role.slice(1)}</span>
                      <span style={{width: 220}}><Cell value={ownStyles[role].family} width={212} onCommit={(v) => setStyle(role, 'family', v)} /></span>
                      <span style={{width: 52}}><Cell value={String(ownStyles[role].sizePx)} width={44} onCommit={(v) => setStyle(role, 'sizePx', v)} /></span>
                      <span style={{width: 52}}><Cell value={String(ownStyles[role].leadingUnits)} width={44} onCommit={(v) => setStyle(role, 'leadingUnits', v)} /></span>
                      <span style={{width: 52}}><Cell value={String(ownStyles[role].weight)} width={44} onCommit={(v) => setStyle(role, 'weight', v)} /></span>
                      <span style={{width: 40}}><button style={btn(ownStyles[role].caps)} onClick={() => setStyle(role, 'caps', !ownStyles[role].caps)}>Aa</button></span>
                      <span style={{width: 52}}><Cell value={String(ownStyles[role].trackingEm)} width={44} onCommit={(v) => setStyle(role, 'trackingEm', v)} /></span>
                    </div>
                  ))}
                  <button style={btn()} onClick={resetStyles}>Reset styles</button>
                </div>
              )}
              {current.unplaced && Object.keys(current.unplaced).length > 0 && (
                <div style={{border: `1px solid ${INK}`, padding: '2px 6px', marginBottom: 8}}>
                  Not placed: {Object.entries(current.unplaced).map(([k, n]) => `${n} ${k}`).join(', ')}
                </div>
              )}
              <div data-pane style={{position: 'relative', width: (lattice.widthUnits + 2) * lattice.unitPx}}>
                <div
                  ref={pane}
                  style={{position: 'relative', border: `1px solid ${GREY}`, padding: lattice.unitPx, fontFamily: body.family, fontSize: body.sizePx,
                    lineHeight: `${body.leadingUnits * lattice.unitPx}px`, fontWeight: body.weight, width: lattice.widthUnits * lattice.unitPx}}
                  dangerouslySetInnerHTML={{__html: html ?? ''}}
                />
                {ref && refOn && (
                  <div data-reference style={{position: 'absolute', left: 1 + lattice.unitPx, top: 1 + lattice.unitPx, width: lattice.widthUnits * lattice.unitPx, height: current.heightUnits * lattice.unitPx, overflow: 'hidden', background: PAPER}}>
                    <img src={ref} alt="" style={{display: 'block', width: '100%'}} />
                  </div>
                )}
                {(
                  <div style={{position: 'absolute', left: 1 + lattice.unitPx, top: 1 + lattice.unitPx, width: lattice.widthUnits * lattice.unitPx, height: current.heightUnits * lattice.unitPx, transform: `scale(${sx},${sy})`}}>
                    {current.format && <div data-screen-line={current.format} style={{position: 'absolute', left: 0, width: '100%', top: Math.round((lattice.widthUnits * SCREEN_FORMATS[current.format].frameH) / FRAME_W) * lattice.unitPx, borderTop: `1px solid ${INK}`, pointerEvents: 'none'}} />}
                    {current.boxes.map((b, i) => {
                      const u = lattice.unitPx
                      const on = sel === i
                      const foot = b.h + (b.caption ? b.caption.rows : 0)
                      const hz = (edge: Edge, st: CSSProperties) => (
                        <div data-handle={edge} onPointerDown={(e) => begin(e, i, edge)} onPointerMove={dragTo} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={() => endDrag()}
                          style={{position: 'absolute', cursor: edge === 'left' || edge === 'right' ? 'ew-resize' : 'ns-resize', touchAction: 'none', ...st}} />
                      )
                      return (
                        <div key={i} data-hit={i} onPointerDown={(e) => begin(e, i, 'move')} onPointerMove={dragTo} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={() => endDrag()}
                          style={{position: 'absolute', left: b.x * u, top: b.y * u, width: b.w * u, height: foot * u, boxSizing: 'border-box',
                            cursor: 'move', touchAction: 'none', zIndex: on ? 2 : 1, outline: on || (ref && refOn) ? `1px solid ${INK}` : 'none', outlineOffset: -1}}>
                          {b.locked && <div data-locked style={{position: 'absolute', left: 0, top: 0, width: 7, height: 7, background: INK, zIndex: 3, pointerEvents: 'none'}} />}
                          {on && hz('left', {left: -3, top: 0, width: 6, height: b.h * u})}
                          {on && hz('right', {right: -3, top: 0, width: 6, height: b.h * u})}
                          {on && hz('top', {top: -3, left: 0, height: 6, width: '100%'})}
                          {on && hz('bottom', {top: b.h * u - 3, left: 0, height: 6, width: '100%'})}
                          {on && (['tl', 'tr', 'bl', 'br'] as const).map((c) => (
                            <div key={c} data-handle={c} onPointerDown={(e) => begin(e, i, c)} onPointerMove={dragTo} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={() => endDrag()}
                              style={{position: 'absolute', width: 9, height: 9, boxSizing: 'border-box', border: `1px solid ${INK}`, background: PAPER, touchAction: 'none', zIndex: 3,
                                cursor: c === 'tl' || c === 'br' ? 'nwse-resize' : 'nesw-resize',
                                ...(c[0] === 't' ? {top: -5} : {top: b.h * u - 4}), ...(c[1] === 'l' ? {left: -5} : {left: b.w * u - 4})}} />
                          ))}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {s.kept.length > 0 && (
        <div style={{marginTop: 16}}>
          <div style={{marginBottom: 4}}>Kept</div>
          <div style={{display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap'}}>
            {s.kept.map((l, i) => (
              <div key={i} data-kept={i} style={{position: 'relative'}}>
                <Thumb layout={l} selected={Object.values(s.openedFrom).includes(i) && s.openedFrom[s.selected] === i} onClick={() => dispatch({type: 'openKept', index: i})} />
                <button style={{...btn(), position: 'absolute', right: 0, top: 0}} onClick={() => unkeep(i)}>x</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export const layoutsTool = {
  name: 'layouts',
  title: 'Layouts',
  component: LayoutsTool,
}
