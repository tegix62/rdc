/*
  An update's sketches: drop or choose any number (filename order gives the
  numbers), watch them go up one by one, see them as a grid. A draft's order
  can be changed by dragging; once sent, the numbers the client has seen stay.
*/
import {useEffect, useRef, useState} from 'react'
import {Box, Card, Flex, Stack, Text} from '@sanity/ui'
import type {Env} from './Composer'
import {uploadQueue, type UploadKind} from './upload'
import {UploadPanel} from './UploadPanel'
import {UploadResume} from './UploadResume'
import type {QueueRecord} from './deviceQueue'
import {COPY} from './ui/copy'
import {SketchSelectBar} from './SketchSelectBar'
import {moveTo, parseNumbers, reverseSelected} from './rangeOps'
import {RButton} from '../button'
import {useNarrow} from './narrow'
import {Icon} from '../icons'

type Item = {id: number; number: number; kind: string; caption: string | null; originalSaved?: boolean}

/** A square thumbnail, fetched only once it comes near the screen: a mood board pool can hold 300 pieces. */
export function Thumb({env, path, label}: {env: Env; path: string; label: string}) {
  const [src, setSrc] = useState('')
  const [near, setNear] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (near || !el) return
    if (typeof IntersectionObserver === 'undefined') return setNear(true)
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect() } }, {rootMargin: '200px'})
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  useEffect(() => {
    if (!near) return
    let live = true
    env.blob(path).then((u) => live && setSrc(u), () => {})
    return () => { live = false }
  }, [env, path, near])
  return src ? <img src={src} alt={label} draggable={false} style={{width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block', background: '#f4f4f4'}} />
    : <div ref={box} style={{width: '100%', aspectRatio: '1', background: '#f4f4f4'}} />
}

/** A dashed zone that takes dropped or chosen files and sends them up in order. */
export function DropZone({env, roomId, phaseId, updateId, kind, disclaimer, accept, idle, button, onDone, before, attr, removed}: {
  env: Env; roomId: number; phaseId: number; updateId?: number; kind: UploadKind; disclaimer: string; accept?: string; idle: string; /** on a phone, where nothing is dropped: a button with these words */ button?: string
  onDone: (added: {id: number; number: number}[]) => Promise<unknown>; before?: () => Promise<boolean>; attr: Record<string, string>; removed?: number
}) {
  const input = useRef<HTMLInputElement>(null)
  const narrow = useNarrow()
  const [progress, setProgress] = useState('')
  const [failed, setFailed] = useState<{name: string; error: string}[]>([])
  const [notSent, setNotSent] = useState<string[]>([])
  const [skipped, setSkipped] = useState<string[]>([])
  // sketches go through the two-phase panel (pre-flight, two bars, device queue); pictures and files keep the plain queue
  const [panel, setPanel] = useState<File[] | null>(null)
  const [batch, setBatch] = useState(0)
  const over = useRef(false) // the panel only says what went up: more files start a new one
  const [busy, setBusy] = useState(false)
  const [resumeRec, setResumeRec] = useState<QueueRecord | null>(null)
  const go = async (list: File[]) => {
    if (kind === 'sketch') {
      if ((panel || resumeRec) && !over.current) { setBusy(true); return }
      if (!list.length || (before && !(await before()))) return
      setBusy(false)
      over.current = false
      setResumeRec(null)
      setBatch((n) => n + 1)
      setPanel(list)
      return
    }
    let added: {id: number; number: number}[] = []
    const files = accept === 'image/*' ? list.filter((f) => f.type.startsWith('image/')) : list
    setSkipped(list.filter((f) => !files.includes(f)).map((f) => f.name))
    if (!files.length || progress || (before && !(await before()))) return
    setFailed([])
    setNotSent([])
    try {
      const r = await uploadQueue(files, {api: env.api, roomId, phaseId, kind, updateId, disclaimer, onProgress: (d, t, name) => setProgress(name ? `${d + 1} of ${t}: ${name}` : '')})
      added = r.added
      setFailed(r.failed)
      setNotSent(r.notSent)
    } finally {
      setProgress('')
      await onDone(added)
    }
  }
  // the whole block this zone sits in takes the drop, not just the dashed strip
  const goRef = useRef(go)
  goRef.current = go
  useEffect(() => {
    const host = input.current?.closest<HTMLElement>('[data-block]')
    if (!host) return
    const files = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
    const over = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); host.style.outline = '2px solid var(--card-focus-ring-color, #1e3a8a)' }
    const leave = (e: DragEvent) => { if (e.relatedTarget instanceof Node && host.contains(e.relatedTarget)) return; host.style.outline = '' }
    const drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); host.style.outline = ''; goRef.current([...e.dataTransfer!.files]) }
    host.addEventListener('dragover', over); host.addEventListener('dragleave', leave); host.addEventListener('drop', drop)
    return () => { host.removeEventListener('dragover', over); host.removeEventListener('dragleave', leave); host.removeEventListener('drop', drop) }
  }, [])
  return (
    <Stack gap={2}>
      {narrow && button ? <div><RButton {...attr} disabled={!!progress} onClick={() => input.current?.click()} style={{minHeight: 44}}>{progress || button}</RButton></div> : <Card {...attr} as="button" type="button" border padding={3} onClick={() => input.current?.click()} style={{width: '100%', borderStyle: 'dashed'}}
        >
        <Text size={1} muted align="center">{progress || idle}</Text>
      </Card>}
      {busy && <div data-upload-problem style={{background: '#f4f4f4', color: '#1a1a1a', padding: 12, fontSize: 15}}>{COPY.upload.busy}</div>}
      {kind === 'sketch' && !panel && !resumeRec && <UploadResume env={env} roomId={roomId} updateId={updateId} onResume={setResumeRec} />}
      {(panel || resumeRec) && <UploadPanel key={batch} onOver={(v) => { over.current = v }} env={env} roomId={roomId} phaseId={resumeRec?.phaseId ?? phaseId} updateId={resumeRec ? resumeRec.updateId : updateId} disclaimer={disclaimer} files={panel ?? []} resume={resumeRec ?? undefined} removed={removed} onDone={onDone} onClose={() => { setPanel(null); setResumeRec(null); setBusy(false) }} />}
      <input ref={input} type="file" accept={accept} multiple hidden onChange={(e) => { go([...(e.currentTarget.files ?? [])]); e.currentTarget.value = '' }} />
      {skipped.length > 0 && (
        <Card data-upload-problem tone="caution" padding={2} border>
          <Text size={1}>Not a picture, so not added: {skipped.join(', ')}.</Text>
        </Card>
      )}
      {failed.length > 0 && (
        <Card data-upload-problem tone="critical" padding={2} border>
          <Stack gap={1}>
            {notSent.length > 0 || failed.length === 1 ? (
              <Text size={1} weight="medium">
                {failed[0].name} didn’t go up: {failed[0].error}.
                {notSent.length > 0 ? ` I stopped there so the numbers stay in order; ${notSent.length} more ${notSent.length === 1 ? 'was' : 'were'} not sent. Drop ${failed[0].name} and the ${notSent.length} after it again.` : ' Drop it again to retry.'}
              </Text>
            ) : (
              <>
                <Text size={1} weight="medium">{failed.length} files didn’t go up. The rest did. Drop them again to retry.</Text>
                {failed.map((f) => <Text key={f.name} size={1}>{f.name}: {f.error}</Text>)}
              </>
            )}
          </Stack>
        </Card>
      )}
    </Stack>
  )
}

export function SketchDrop({env, roomId, phaseId, updateId, sent, items, disclaimer, onChanged, onAdded, confirmLive, all, onOrder}: {
  env: Env; roomId: number; phaseId: number; updateId: number; sent: boolean; items: Item[]; disclaimer: string
  onChanged: () => Promise<unknown>; /** after new sketches went up: the page must show them */ onAdded?: (added: {id: number; number: number}[]) => Promise<unknown>; confirmLive: () => Promise<boolean>
  /** every sketch of the update in number order, when this list is only some of them */ all?: Item[]
  /** a group of pictures keeps its own order, so it is saved with the group and no number moves */ onOrder?: (ids: number[]) => Promise<unknown>
}) {
  const narrow = useNarrow()
  const [dragging, setDragging] = useState<number | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [removed, setRemoved] = useState(0) // how often sketches were removed: the count of the last upload goes with them
  const [found, setFound] = useState<number | null>(null)
  const list = onOrder ? items : [...items].sort((a, b) => a.number - b.number)
  const order = list.map((i) => i.id)
  const pickedIds = () => order.filter((id) => picked.has(id))
  const reorderTo = async (next: number[]) => {
    try {
      if (onOrder) await onOrder(next)
      else {
        // the order names every sketch of the update; the ones listed elsewhere keep their places
        const mine = new Set(order)
        let k = 0
        const ids = all ? [...all].sort((a, b) => a.number - b.number).map((i) => (mine.has(i.id) ? next[k++] : i.id)) : next
        await env.api(`/updates/${updateId}/items/order`, {method: 'POST', json: {itemIds: ids}})
      }
      env.forgetPictures?.()
      setFound(null)
      await onChanged()
    } catch (e) { env.onFail(e) }
  }
  const selectText = (text: string) => {
    const nums = new Set(parseNumbers(text, list[0]?.number ?? 1, list[list.length - 1]?.number ?? 1))
    setPicked(new Set(list.filter((i) => nums.has(i.number)).map((i) => i.id)))
  }
  const removeSelected = async () => {
    const ids = pickedIds()
    if (!ids.length) return
    const ask = (sent ? COPY.sketchTools.removeAskSent : COPY.sketchTools.removeAsk).replace('{n}', String(ids.length))
    if (!(await env.sure(ask, 'Remove'))) return
    try {
      for (const id of ids) await env.api(`/items/${id}`, {method: 'DELETE'})
      setRemoved((n) => n + 1)
      setPicked(new Set())
      await onChanged()
    } catch (e) { env.onFail(e); await onChanged() } // what was already removed drops out of the selection with the list
  }
  const jumpTo = (n: number) => {
    const tile = list.find((i) => i.number === n)
    if (!tile) return false
    setFound(n)
    requestAnimationFrame(() => document.querySelector(`[data-sketch][data-number="${n}"]`)?.scrollIntoView({block: 'center'}))
    return true
  }
  const reorder = async (overId: number) => {
    if (dragging == null || dragging === overId) return
    const ids = list.map((i) => i.id)
    const from = ids.indexOf(dragging)
    const to = ids.indexOf(overId)
    ids.splice(from, 1)
    ids.splice(to, 0, dragging)
    try {
      await env.api(`/updates/${updateId}/items/order`, {method: 'POST', json: {itemIds: ids}})
      env.forgetPictures?.()
      await onChanged()
    } catch (e) { env.onFail(e) }
  }
  const remove = async (i: Item) => {
    if (!(await env.sure(`Remove sketch ${i.number}? ${sent ? 'The client sees it at once. ' : ''}Its number is retired, never reused.`, 'Remove'))) return
    try {
      await env.api(`/items/${i.id}`, {method: 'DELETE'})
      setRemoved((n) => n + 1)
      await onChanged()
    } catch (e) { env.onFail(e) }
  }
  return (
    <Stack gap={2}>
      <DropZone env={env} roomId={roomId} phaseId={phaseId} updateId={updateId} kind="sketch" removed={removed} disclaimer={disclaimer} accept="image/*" attr={onOrder ? {'data-group-drop': ''} : {'data-sketch-drop': ''}}
        button={onOrder ? (list.length ? 'Add more pictures' : 'Add pictures') : list.length ? 'Add more sketches' : 'Add sketches'}
        idle={onOrder ? (list.length ? 'Drop more pictures, or click to choose' : 'Drop pictures here, or click to choose. The client gets a smaller, watermarked copy.') : list.length ? 'Drop more sketches, or click to choose' : 'Drop sketches here, or click to choose. Numbered in filename order; the client gets a smaller, watermarked copy.'}
        before={sent ? confirmLive : undefined} onDone={async (added) => { await onChanged(); if (added.length) await onAdded?.(added) }} />
      {list.length > 0 && (
        <>
          <div><RButton data-select-toggle aria-pressed={selecting} onClick={() => { setSelecting(!selecting); setFound(null); if (selecting) setPicked(new Set()) }} style={{minHeight: 44}}>{selecting ? COPY.sketchTools.done : COPY.sketchTools.select}</RButton></div>
          {selecting && <SketchSelectBar count={pickedIds().length} sent={sent} onSelectText={selectText} onSelectAll={() => setPicked(new Set(order))} onClear={() => setPicked(new Set())}
            onMove={(to) => reorderTo(moveTo(order, pickedIds(), to))} onReverse={() => reorderTo(reverseSelected(order, pickedIds()))} onRemove={removeSelected} onJump={jumpTo} />}
          <div data-sketch-grid style={{display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${narrow ? 96 : 64}px, 1fr))`, gap: 6}}>
            {list.map((i) => (
              <div key={i.id} data-sketch data-number={i.number} draggable={(!sent || !!onOrder) && !selecting} title={sent && !onOrder ? `Sketch ${i.number}` : `Sketch ${i.number}: drag to reorder`} {...(picked.has(i.id) ? {'data-selected': ''} : {})} {...(found === i.number ? {'data-found': ''} : {})}
                onClick={selecting ? () => setPicked((p) => { const n = new Set(p); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); return n }) : undefined}
                onDragStart={() => setDragging(i.id)} onDragEnd={() => setDragging(null)} onDragOver={(e) => { if (dragging != null) e.preventDefault() }}
                onDrop={(e) => { e.preventDefault(); reorder(i.id); setDragging(null) }}
                style={{position: 'relative', border: picked.has(i.id) ? '3px solid #002885' : found === i.number ? '3px solid #1a1a1a' : '1px solid #1a1a1a', cursor: selecting ? 'pointer' : sent ? 'default' : 'grab', opacity: dragging === i.id ? 0.4 : 1}}>
                <Thumb env={env} path={`/files/${i.number}`} label={`Sketch ${i.number}`} />
                {i.originalSaved === false && <span data-original-waiting style={{position: 'absolute', left: 0, top: 0, right: 0, background: '#fff', color: '#1a1a1a', border: '1px solid #1a1a1a', fontFamily: "'Inter Tight', system-ui, sans-serif", fontWeight: 600, fontSize: 11, lineHeight: 1.2, padding: '2px 4px'}}>{COPY.upload.waitingTag}</span>}
                <Flex align="center" style={{position: 'absolute', left: 0, right: 0, bottom: 0, background: '#fff'}}>
                  <Box flex={1} paddingX={1}><Text size={0} weight="semibold">{i.number}</Text></Box>
                  <RButton small variant="quiet" aria-label={`Remove sketch ${i.number}`} onClick={(e) => { e.stopPropagation(); remove(i) }}><Icon name="close" size={16} /></RButton>
                </Flex>
              </div>
            ))}
          </div>
          <Text size={0} muted>{sent && !onOrder ? 'Sent: the client has seen these numbers, so their order stays.' : selecting ? 'Tap sketches to select them.' : narrow ? `To change the order, select sketches and move them.${onOrder ? '' : ' The numbers follow.'}` : onOrder ? 'Drag to change the order.' : 'Drag to change the order; the numbers follow.'}</Text>
        </>
      )}
    </Stack>
  )
}
