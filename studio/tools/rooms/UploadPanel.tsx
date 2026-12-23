/*
  The upload screens (boards 13 to 17): pre-flight, two bars while it runs, paused, and a finish checked against the
  room. It drives uploadBatch (small copy first, original second), keeps the batch on the device until every original
  is saved, holds the screen awake, and pauses by itself when the page is hidden. Plain elements, no Sanity UI.
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {makeClientVersion} from '../../lib/roomsWatermark'
import type {Env} from './Composer'
import {preflight, rangeText, sizeText, type Preflight} from './preflight'
import {loadSeen, memoryStore, newBatchId, safeStore, saveSeen, type QueueRecord, type QueueStore} from './deviceQueue'
import {uploadBatch, type BatchFile, type BatchRow} from './uploadBatch'
import {keepAwake} from './wakeLock'
import {RButton} from '../button'
import {COPY} from './ui/copy'
import {COLOR, FONT} from '../look'

const U = COPY.upload
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''))

type Phase = 'preflight' | 'running' | 'paused' | 'done'
type Verified = {inRoom: number; originals: number; numbers: number[]; checked: boolean}

export function UploadPanel({env, roomId, phaseId, updateId, disclaimer, files, resume, removed = 0, onOver, onDone, onClose}: {
  env: Env; roomId: number; phaseId: number; updateId?: number; disclaimer: string
  files: File[]; resume?: QueueRecord
  /** Goes up when sketches are removed: a finished count is then wrong, so it goes. */
  removed?: number
  /** nothing is uploading any more, and nothing can be tried again: more files may take its place */
  onOver?: (over: boolean) => void
  onDone: (added: {id: number; number: number}[]) => Promise<unknown>; onClose: () => void
}) {
  const [phase, setPhase] = useState<Phase>(resume ? 'running' : 'preflight')
  const [rows, setRows] = useState<BatchRow[]>([])
  const [skip, setSkip] = useState<Set<File>>(new Set())
  const [pre] = useState<Preflight>(() => preflight(files, loadSeen(updateId), {onlyImages: true, connection: (navigator as unknown as {connection?: {type?: string; effectiveType?: string}}).connection}))
  const [held, setHeld] = useState<boolean | null>(null)
  const [durable, setDurable] = useState<boolean | null>(null)
  const [away, setAway] = useState(false)
  const [verified, setVerified] = useState<Verified | null>(null)
  const stopRef = useRef(false)
  const awayRef = useRef(false)
  const runningRef = useRef(false)
  const startingRef = useRef(false)
  const durableRef = useRef(false)
  const [source, setSource] = useState<'device' | 'memory'>('memory')
  const mountedRef = useRef(true)
  const lockRef = useRef<{release: () => Promise<void>} | null>(null)
  const storeRef = useRef<QueueStore | null>(null)
  const recRef = useRef<QueueRecord | null>(null)
  const filesRef = useRef<BatchFile[]>([])
  const reservedRef = useRef<Record<string, number>>({})
  const rowsRef = useRef<BatchRow[]>([])

  const addedNow = () => rowsRef.current.filter((r) => r.id != null).map((r) => ({id: r.id as number, number: r.number as number}))
  const finish = useCallback(async (failedOnly: boolean) => {
    await lockRef.current?.release(); lockRef.current = null
    let v: Verified = {inRoom: 0, originals: 0, numbers: [], checked: false}
    try {
      const room = await env.api<{items: {uploadKey: string | null; number: number; originalSaved: boolean; deleted?: number}[]}>(`/rooms/${roomId}`)
      const mine = new Set(filesRef.current.map((f) => f.key))
      const found = room.items.filter((i) => i.uploadKey && mine.has(i.uploadKey) && !i.deleted)
      v = {inRoom: found.length, originals: found.filter((i) => i.originalSaved).length, numbers: found.map((i) => i.number), checked: true}
    } catch { /* the line below says the check could not run */ }
    setVerified(v)
    const clean = rowsRef.current.every((r) => r.state === 'done')
    if (clean && recRef.current) { try { await storeRef.current?.remove(recRef.current.id) } catch { /* nothing to remove */ } }
    saveSeen(updateId, filesRef.current.filter((f) => rowsRef.current.some((r) => r.key === f.key && r.id != null)).map((f) => ({name: f.file.name, size: f.file.size})))
    setPhase('done')
    void failedOnly
    await onDone(addedNow())
  }, [env, roomId, updateId, onDone])

  // iOS Safari makes the picker's File handles unreadable once the page has slept, so every run reads the files back
  // from the device store (IndexedDB blobs are kept on disk) and falls back to the handles only when there is no store
  const fromDevice = async (batch: BatchFile[]): Promise<BatchFile[]> => {
    if (!durableRef.current || !recRef.current || !storeRef.current) { setSource('memory'); return batch }
    try {
      const saved = (await storeRef.current.all()).find((r) => r.id === recRef.current!.id)
      if (!saved) { setSource('memory'); return batch }
      const byKey = new Map(saved.files.map((x) => [x.key, new File([x.blob], x.name, {type: x.type})]))
      filesRef.current = filesRef.current.map((f) => ({key: f.key, file: byKey.get(f.key) ?? f.file}))
      setSource('device')
      return batch.map((f) => ({key: f.key, file: byKey.get(f.key) ?? f.file}))
    } catch { setSource('memory'); return batch }
  }

  const run = useCallback(async (batch: BatchFile[]) => {
    if (runningRef.current) return
    runningRef.current = true
    stopRef.current = false
    let again = false
    setPhase('running')
    batch = await fromDevice(batch)
    if (!lockRef.current) { const l = await keepAwake(); lockRef.current = l; setHeld(l.held) }
    try {
      const r = await uploadBatch(batch, {
        api: env.api, roomId, phaseId, kind: 'sketch', updateId,
        reserved: reservedRef.current,
        prepare: async (f) => { const c = await makeClientVersion(f, {disclaimer}); return {client: c.file, width: c.width, height: c.height} },
        shouldStop: () => stopRef.current,
        onReserved: (m) => { reservedRef.current = {...reservedRef.current, ...m}; if (recRef.current) { recRef.current.reserved = reservedRef.current; void storeRef.current?.put(recRef.current).catch(() => {}) } },
        onRow: (row, all) => {
          // keep the rows of earlier calls (a retry runs only some files)
          const merged = new Map(rowsRef.current.map((x) => [x.key, x]))
          for (const x of all) merged.set(x.key, x)
          rowsRef.current = filesRef.current.map((f) => merged.get(f.key)).filter(Boolean) as BatchRow[]
          setRows(rowsRef.current)
        },
      })
      if (!mountedRef.current) { await lockRef.current?.release(); lockRef.current = null; return } // the panel is gone: the batch stays on the device for the banner
      if (r.stopped) {
        await lockRef.current?.release(); lockRef.current = null
        setPhase('paused')
        await onDone(addedNow())
        // the page came back while this run was still ending: pick up again, once this run has let go
        if (awayRef.current && document.visibilityState === 'visible' && mountedRef.current) again = true
      } else { awayRef.current = false; await finish(false) }
    } finally { runningRef.current = false }
    if (again) { awayRef.current = false; setAway(false); void run(remaining()) }
  }, [env, roomId, phaseId, updateId, disclaimer, finish, onDone])

  const remaining = () => filesRef.current.filter((f) => rowsRef.current.find((r) => r.key === f.key)?.state !== 'done')

  const start = async () => {
    const list = pre.accepted.filter((f) => !skip.has(f))
    if (!list.length || startingRef.current || runningRef.current) return
    startingRef.current = true
    const {store, durable: d} = await safeStore()
    storeRef.current = store; setDurable(d); durableRef.current = d
    const id = newBatchId()
    const rec: QueueRecord = {id, roomId, phaseId, updateId, kind: 'sketch', label: `${list.length}`, createdAt: Date.now(), reserved: {}, files: list.map((f, i) => ({key: `${id}-${i}`, name: f.name, size: f.size, type: f.type, blob: f}))}
    recRef.current = rec
    try { await store.put(rec) } catch { storeRef.current = memoryStore(); await storeRef.current.put(rec); setDurable(false); durableRef.current = false } // the device would not take it: keep it for this visit
    filesRef.current = rec.files.map((x) => ({file: new File([x.blob], x.name, {type: x.type}), key: x.key}))
    startingRef.current = false
    void run(filesRef.current)
  }

  // a batch left on the device by an earlier visit
  useEffect(() => {
    if (!resume) return
    void (async () => {
      const {store, durable: d} = await safeStore()
      storeRef.current = store; setDurable(d); durableRef.current = d
      recRef.current = resume
      reservedRef.current = resume.reserved
      filesRef.current = resume.files.map((x) => ({file: new File([x.blob], x.name, {type: x.type}), key: x.key}))
      void run(filesRef.current)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // leaving the page pauses; coming back picks up by itself
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === 'hidden' && runningRef.current && !stopRef.current) { awayRef.current = true; setAway(true); stopRef.current = true }
      else if (document.visibilityState === 'visible' && awayRef.current && !runningRef.current && phase === 'paused') { awayRef.current = false; setAway(false); void run(remaining()) }
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [phase, run])
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; stopRef.current = true; void lockRef.current?.release() } }, [])

  const pause = () => { stopRef.current = true }
  const retryFailed = () => { const bad = new Set(rowsRef.current.filter((r) => r.state === 'failed').map((r) => r.key)); void run(filesRef.current.filter((f) => bad.has(f.key))) }

  const total = rows.length || filesRef.current.length
  const copies = rows.filter((r) => r.id != null).length
  const originals = rows.filter((r) => r.originalSaved).length
  const failed = rows.filter((r) => r.state === 'failed')
  const over = phase === 'done' && !failed.length // never while something is uploading or can be tried again
  useEffect(() => onOver?.(over), [over]) // eslint-disable-line react-hooks/exhaustive-deps
  const closeIt = useRef(onClose)
  closeIt.current = onClose
  const seenRemoved = useRef(removed)
  useEffect(() => { if (removed !== seenRemoved.current && over) closeIt.current(); seenRemoved.current = removed }, [removed]) // eslint-disable-line react-hooks/exhaustive-deps
  const waitingOriginals = total - originals

  const box = {fontFamily: FONT.body, color: COLOR.ink, background: COLOR.white, padding: 12, display: 'flex', flexDirection: 'column', gap: 12} as const
  const head = {fontFamily: FONT.head, fontWeight: 600, fontSize: 18, margin: 0} as const
  const p = {fontFamily: FONT.body, fontSize: 15, margin: 0, lineHeight: 1.4} as const
  const Bar = ({label, a, b, note, attr}: {label: string; a: number; b: number; note: string; attr: string}) => (
    <div {...{[attr]: ''}} style={{display: 'flex', flexDirection: 'column', gap: 4}}>
      <div style={{display: 'flex', justifyContent: 'space-between', fontFamily: FONT.head, fontWeight: 600, fontSize: 15}}><span>{label}</span><span data-count>{fill(U.ofN, {a, b})}</span></div>
      <div style={{background: COLOR.gray, height: 12}}><div style={{background: COLOR.navy, height: 12, width: `${b ? Math.round((a / b) * 100) : 0}%`}} /></div>
      <p style={p}>{note}</p>
    </div>
  )
  const mark = (r: BatchRow) => r.state === 'failed' ? U.markFailed : r.state === 'done' ? U.markOriginal : r.state === 'original' ? U.markSaving : r.id != null ? U.markCopy : ''
  const list = (
    <div data-upload-rows style={{display: 'flex', flexDirection: 'column', gap: 4}}>
      {rows.slice(0, 12).map((r) => (
        <div key={r.key} style={{display: 'flex', gap: 8, alignItems: 'center', fontFamily: FONT.body, fontSize: 15, padding: '6px 8px', background: COLOR.gray}}>
          <b style={{fontFamily: FONT.head, minWidth: 32}}>{r.number ?? ''}</b><span style={{flex: 1, overflowWrap: 'anywhere'}}>{r.name}</span>
          <span style={{fontFamily: FONT.head, fontWeight: 600, color: r.state === 'failed' ? COLOR.alert : COLOR.ink}}>{mark(r)}</span>
        </div>
      ))}
      {rows.length > 12 && <p style={p}>{fill(U.more, {n: rows.length - 12})}</p>}
    </div>
  )

  if (phase === 'preflight') {
    const n = pre.accepted.length - skip.size
    return (
      <div data-upload="preflight" style={box}>
        <h3 style={head}>{n === 1 ? U.addOne : fill(U.addN, {n})}</h3>
        <p style={p}>{pre.count === 1 ? fill(U.summaryOne, {size: sizeText(pre.bytes)}) : fill(U.summary, {n: pre.count, size: sizeText(pre.bytes)})}</p>
        {pre.skipped.length > 0 && <p data-upload-skipped style={p}>{fill(U.skipped, {names: pre.skipped.join(', ')})}</p>}
        {pre.cellular && <div data-upload-cellular style={{background: COLOR.gray, padding: 12}}><b style={{fontFamily: FONT.head}}>{U.cellularHead}</b><p style={p}>{U.cellular}</p></div>}
        {pre.repeats.map((r) => (
          <div key={r.file.name + r.file.size} data-upload-repeat style={{background: COLOR.gray, padding: 12, display: 'flex', flexDirection: 'column', gap: 8}}>
            <b style={{fontFamily: FONT.head}}>{fill(U.repeatHead, {name: r.file.name})}</b>
            <p style={p}>{U.repeatBody}</p>
            <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
              <RButton data-upload-skip aria-pressed={skip.has(r.file)} onClick={() => setSkip(new Set([...skip, r.file]))} style={{minHeight: 44}}>{U.skipIt}</RButton>
              <RButton data-upload-anyway aria-pressed={!skip.has(r.file)} onClick={() => { const s = new Set(skip); s.delete(r.file); setSkip(s) }} style={{minHeight: 44}}>{U.addAnyway}</RButton>
            </div>
          </div>
        ))}
        <p style={p}>{U.keepOpen}</p>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          <RButton data-upload-go variant="primary" onClick={start} disabled={n < 1} style={{minHeight: 44}}>{n === 1 ? U.addOne : fill(U.addN, {n})}</RButton>
          <RButton data-upload-cancel onClick={onClose} style={{minHeight: 44}}>{U.cancel}</RButton>
        </div>
      </div>
    )
  }

  if (phase === 'done') {
    const v = verified
    const inRoom = v?.checked ? v.inRoom : copies
    const orig = v?.checked ? v.originals : originals
    return (
      <div data-upload="done" style={box}>
        <h3 style={head}>{total === 1 ? U.doneHeadOne : fill(U.doneHead, {n: total})}</h3>
        <p data-upload-checked style={p}>
          {v?.checked ? `${fill(U.doneRange, {range: rangeText(v.numbers)})} ${inRoom === total ? U.nothingMissing : fill(U.missing, {n: total - inRoom})}` : U.checkFailed}
        </p>
        <div data-upload-copies-in><b style={{fontFamily: FONT.head}}>{fill(U.copiesIn, {a: inRoom, b: total})}</b><p style={p}>{U.copiesInNote}</p></div>
        <div data-upload-originals-in><b style={{fontFamily: FONT.head}}>{fill(U.originalsIn, {a: orig, b: total})}</b><p style={p}>{U.originalsInNote}</p></div>
        {pre.skipped.length > 0 && <p style={p}>{fill(U.skipped, {names: pre.skipped.join(', ')})}</p>}
        {failed.length > 0 && (
          <div data-upload-problem style={{background: COLOR.gray, padding: 12, display: 'flex', flexDirection: 'column', gap: 8}}>
            <b style={{fontFamily: FONT.head, color: COLOR.alert}}>{fill(U.failedHead, {n: failed.length})}</b>
            {failed.map((f) => <p key={f.key} style={p}>{f.name}: {f.error}</p>)}
            <div><RButton data-upload-retry variant="primary" onClick={retryFailed} style={{minHeight: 44}}>{U.retry}</RButton></div>
          </div>
        )}
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          <RButton data-upload-see variant="primary" onClick={onClose} style={{minHeight: 44}}>{U.seeSketches}</RButton>
          <RButton data-upload-more onClick={onClose} style={{minHeight: 44}}>{U.addMore}</RButton>
        </div>
      </div>
    )
  }

  if (phase === 'paused') {
    return (
      <div data-upload="paused" data-upload-source={source} style={box}>
        <h3 style={head}>{U.pausedHead}</h3>
        <p style={p}>{fill(away ? U.pausedAway : U.pausedHand, {a: copies, b: total, c: waitingOriginals})}</p>
        <Bar label={U.inRoom} a={copies} b={total} note="" attr="data-upload-copies" />
        <Bar label={U.originalsSaved} a={originals} b={total} note="" attr="data-upload-originals" />
        {durable === false && <p data-upload-notresumable style={p}>{U.notResumable}</p>}
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          <RButton data-upload-resume variant="primary" onClick={() => { awayRef.current = false; setAway(false); void run(remaining()) }} style={{minHeight: 44}}>{U.resume}</RButton>
          <RButton data-upload-later onClick={onClose} style={{minHeight: 44}}>{U.finishLater}</RButton>
        </div>
      </div>
    )
  }

  return (
    <div data-upload="running" data-upload-source={source} style={box}>
      <h3 style={head}>{U.adding}</h3>
      <Bar label={U.inRoom} a={copies} b={total} note={U.copiesNote} attr="data-upload-copies" />
      <Bar label={U.originalsSaved} a={originals} b={total} note={U.originalsNote} attr="data-upload-originals" />
      {list}
      {held != null && <p data-upload-awake={held ? 'on' : 'off'} style={p}>{held ? U.awakeOn : U.awakeOff}</p>}
      {durable === false && <p data-upload-notresumable style={p}>{U.notResumable}</p>}
      <div><RButton data-upload-pause onClick={pause} style={{minHeight: 44}}>{U.pause}</RButton></div>
    </div>
  )
}
