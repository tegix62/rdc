import {useState} from 'react'
import {cleanLatticeSpec} from '../../src/lib/layout/lattices'
import {INK} from '../../src/lib/layout/render'
import type {Lattice, LatticeSpec} from '../../src/lib/layout/types'
import {Cell, btn} from './ui'

/*
  The lattice editor: name, unit, width, header strip and a table of layers.
  A layer is either equal columns (count, column, gap) or tracks typed as a
  list ("4 12 8 8 8 8" with the layer's gap). Every layer must fill the width
  exactly; the checker says how far off it is. Saved lattices are data in the
  dataset (geometry only); a layout carries a copy of the lattice it used.
*/

interface Draft {
  id: string; name: string; unitPx: string; widthUnits: string; headerUnits: string
  layers: {count: string; colUnits: string; gapUnits: string; tracks: string}[]
}

const toDraft = (l: Lattice): Draft => ({
  id: l.def?.id ?? '', name: l.def ? l.name : `${l.name} copy`, unitPx: String(l.unitPx), widthUnits: String(l.widthUnits), headerUnits: String(l.headerUnits),
  layers: l.layers.map((x) => ({count: String(x.count), colUnits: String(x.colUnits), gapUnits: String(x.gapUnits), tracks: x.tracks ? x.tracks.join(' ') : ''})),
})

const toSpec = (d: Draft, id: string): LatticeSpec => cleanLatticeSpec({
  id, name: d.name, unitPx: d.unitPx, widthUnits: d.widthUnits, headerUnits: d.headerUnits,
  layers: d.layers.map((l) => {
    const tracks = l.tracks.trim() ? l.tracks.trim().split(/[\s,]+/) : null
    return tracks ? {gapUnits: l.gapUnits, tracks} : {count: l.count, colUnits: l.colUnits, gapUnits: l.gapUnits}
  }),
})

export function LatticeEditor({base, saved, onSave, onDelete}: {
  base: Lattice // what a new lattice starts from: the one being used
  saved: Lattice[]
  onSave: (spec: LatticeSpec, existing: boolean) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(base))
  const [error, setError] = useState('')
  const set = (k: keyof Omit<Draft, 'layers' | 'id'>, v: string) => setDraft({...draft, [k]: v})
  const setLayer = (i: number, k: 'count' | 'colUnits' | 'gapUnits' | 'tracks', v: string) =>
    setDraft({...draft, layers: draft.layers.map((l, j) => (j === i ? {...l, [k]: v} : l))})

  const save = async () => {
    try {
      const existing = !!draft.id
      const spec = toSpec(draft, draft.id || `lat-${Math.random().toString(36).slice(2, 10)}`)
      setError('')
      await onSave(spec, existing)
      setDraft({...draft, id: spec.id})
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div data-lattice-editor style={{border: `1px solid ${INK}`, padding: 6, marginBottom: 8, maxWidth: 640}}>
      <div style={{display: 'flex', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', rowGap: 4}}>
        <span style={{marginRight: 6}}>Saved</span>
        {saved.map((l) => (
          <button key={l.id} style={btn(draft.id === l.id)} onClick={() => { setDraft(toDraft(l)); setError('') }}>{l.name}</button>
        ))}
        <button style={{...btn(), marginLeft: saved.length ? 8 : 0}} onClick={() => { setDraft({...toDraft(base), id: '', name: base.def ? `${base.name} copy` : `${base.name} copy`}); setError('') }}>New from this</button>
      </div>
      <div style={{display: 'flex', alignItems: 'center', marginBottom: 6}}>
        <span style={{width: 60}}>Name</span><Cell value={draft.name} width={160} onCommit={(v) => set('name', v)} />
        <span style={{width: 40, marginLeft: 12}}>Unit</span><Cell value={draft.unitPx} width={40} onCommit={(v) => set('unitPx', v)} />
        <span style={{width: 48, marginLeft: 12}}>Width</span><Cell value={draft.widthUnits} width={44} onCommit={(v) => set('widthUnits', v)} />
        <span style={{width: 52, marginLeft: 12}}>Header</span><Cell value={draft.headerUnits} width={44} onCommit={(v) => set('headerUnits', v)} />
      </div>
      <div style={{display: 'flex', marginBottom: 4}}>
        <span style={{width: 60}}>Layer</span><span style={{width: 60}}>Columns</span><span style={{width: 60}}>Column</span><span style={{width: 60}}>Gap</span><span>Tracks (overrides columns)</span>
      </div>
      {draft.layers.map((l, i) => (
        <div key={i} style={{display: 'flex', alignItems: 'center', marginBottom: 4}}>
          <span style={{width: 60}}>{i + 1}</span>
          <span style={{width: 60}}><Cell value={l.count} width={50} onCommit={(v) => setLayer(i, 'count', v)} /></span>
          <span style={{width: 60}}><Cell value={l.colUnits} width={50} onCommit={(v) => setLayer(i, 'colUnits', v)} /></span>
          <span style={{width: 60}}><Cell value={l.gapUnits} width={50} onCommit={(v) => setLayer(i, 'gapUnits', v)} /></span>
          <Cell value={l.tracks} width={180} onCommit={(v) => setLayer(i, 'tracks', v)} />
          <button style={{...btn(), marginLeft: 8}} onClick={() => setDraft({...draft, layers: draft.layers.filter((_, j) => j !== i)})}>x</button>
        </div>
      ))}
      <div style={{display: 'flex', alignItems: 'center', marginTop: 6}}>
        <button style={btn()} onClick={() => setDraft({...draft, layers: [...draft.layers, {count: '2', colUnits: '28', gapUnits: '2', tracks: ''}]})}>Add layer</button>
        <button style={{...btn(true), marginLeft: 8}} onClick={save}>Save lattice</button>
        {draft.id && <button style={{...btn(), marginLeft: 8}} onClick={async () => { try { await onDelete(draft.id); setDraft(toDraft(base)); setError('') } catch (e) { setError((e as Error).message) } }}>Delete</button>}
        {error && <span data-lattice-error style={{marginLeft: 8}}>{error}</span>}
      </div>
    </div>
  )
}
