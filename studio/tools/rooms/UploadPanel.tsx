/*
  The upload screens (boards 13 to 17): pre-flight, two bars while it runs, paused, and a finish checked against the
  room. They only show the upload: it runs in uploadJob.ts, so it goes on when they leave the screen. Plain elements,
  no Sanity UI.
*/
import {useEffect, useRef} from 'react'
import {rangeText, sizeText} from './preflight'
import type {BatchRow} from './uploadBatch'
import {useJobState, useShown, type Job} from './uploadJob'
import {RButton} from '../button'
import {COPY} from './ui/copy'
import {COLOR, FONT} from '../look'

const U = COPY.upload
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''))

export function UploadPanel({job, disclaimer, removed = 0, onClose, deck}: {
  deck?: boolean
  job: Job; /** the words watermarked on the client copy */ disclaimer: string
  /** Goes up when sketches are removed: a finished count is then wrong, so it goes. */
  removed?: number
  onClose?: () => void
}) {
  const {phase, rows, skip, held, durable, away, verified, source, total: chosen} = useJobState(job)
  useShown(job)
  const pre = job.pre
  const U: Record<keyof typeof COPY.upload, string> = deck ? {...COPY.upload, ...COPY.deck.upload} : COPY.upload
  const close = () => { job.close(); onClose?.() }

  const total = rows.length || chosen
  const copies = rows.filter((r) => r.id != null).length
  const originals = rows.filter((r) => r.originalSaved).length
  const failed = rows.filter((r) => r.state === 'failed')
  const over = job.over() // never while something is uploading or can be tried again
  const closeIt = useRef(close)
  closeIt.current = close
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
              <RButton data-upload-skip aria-pressed={skip.has(r.file)} onClick={() => job.setSkip(new Set([...skip, r.file]))} style={{minHeight: 44}}>{U.skipIt}</RButton>
              <RButton data-upload-anyway aria-pressed={!skip.has(r.file)} onClick={() => { const s = new Set(skip); s.delete(r.file); job.setSkip(s) }} style={{minHeight: 44}}>{U.addAnyway}</RButton>
            </div>
          </div>
        ))}
        <p style={p}>{U.keepOpen}</p>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          <RButton data-upload-go variant="primary" onClick={() => job.start(disclaimer)} disabled={n < 1} style={{minHeight: 44}}>{n === 1 ? U.addOne : fill(U.addN, {n})}</RButton>
          <RButton data-upload-cancel onClick={close} style={{minHeight: 44}}>{U.cancel}</RButton>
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
        <div data-upload-copies-in><b style={{fontFamily: FONT.head}}>{fill(U.copiesIn, {a: inRoom, b: total})}</b><p style={p}>{job.plain ? U.copiesInPlain : U.copiesInNote}</p></div>
        <div data-upload-originals-in><b style={{fontFamily: FONT.head}}>{fill(U.originalsIn, {a: orig, b: total})}</b><p style={p}>{U.originalsInNote}</p></div>
        {pre.skipped.length > 0 && <p style={p}>{fill(U.skipped, {names: pre.skipped.join(', ')})}</p>}
        {failed.length > 0 && (
          <div data-upload-problem style={{background: COLOR.gray, padding: 12, display: 'flex', flexDirection: 'column', gap: 8}}>
            <b style={{fontFamily: FONT.head, color: COLOR.alert}}>{fill(U.failedHead, {n: failed.length})}</b>
            {failed.map((f) => <p key={f.key} style={p}>{f.name}: {f.error}</p>)}
            <div><RButton data-upload-retry variant="primary" onClick={job.retryFailed} style={{minHeight: 44}}>{U.retry}</RButton></div>
          </div>
        )}
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          <RButton data-upload-see variant="primary" onClick={close} style={{minHeight: 44}}>{U.seeSketches}</RButton>
          <RButton data-upload-more onClick={close} style={{minHeight: 44}}>{U.addMore}</RButton>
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
          <RButton data-upload-resume variant="primary" onClick={job.resume} style={{minHeight: 44}}>{U.resume}</RButton>
          <RButton data-upload-later onClick={close} style={{minHeight: 44}}>{U.finishLater}</RButton>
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
      <div><RButton data-upload-pause onClick={job.pause} style={{minHeight: 44}}>{U.pause}</RButton></div>
    </div>
  )
}
