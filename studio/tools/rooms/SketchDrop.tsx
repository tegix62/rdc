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
import {startJob, useJobAt} from './uploadJob'
import {COPY} from './ui/copy'
import {SketchSelectBar} from './SketchSelectBar'
import {inSlots, moveTo, parseNumbers, reverseSelected} from './rangeOps'
import {RButton} from '../button'
import {COLOR} from '../look'
import {useNarrow} from './narrow'
import {useDrag} from '../useDrag'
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
  return src ? <img src={src} alt={label} draggable={false} style={{width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block', background: COLOR.gray}} />
    : <div ref={box} style={{width: '100%', aspectRatio: '1', background: COLOR.gray}} />
}

/** A dashed zone that takes dropped or chosen files and sends them up in order. */
export function DropZone({env, roomId, phaseId, updateId, kind, disclaimer = '', accept, idle, button, onDone, before, attr, removed, into, deck}: {
  /** in a deck: its copies are not watermarked, and it has no sketches */
  deck?: boolean
  env: Env; roomId: number; phaseId: number; updateId?: number; /** the Media block they are for, past the first */ into?: string; kind: UploadKind | 'sketch'; /** sketches: the words watermarked on the client copy */ disclaimer?: string; accept?: string; idle: string; /** on a phone, where nothing is dropped: a button with these words */ button?: string
  /** pictures and files; sketches report to the update's screen (ownUploads), which is there when this zone is not */
  onDone?: (added: {id: number; number: number}[]) => Promise<unknown>; before?: () => Promise<boolean>; attr: Record<string, string>; removed?: number
}) {
  const input = useRef<HTMLInputElement>(null)
  const narrow = useNarrow()
  const [progress, setProgress] = useState('')
  const [failed, setFailed] = useState<{name: string; error: string}[]>([])
  const [skipped, setSkipped] = useState<string[]>([])
  // sketches go through the two-phase panel (pre-flight, two bars, device queue); pictures and files keep the plain queue
  const place = {roomId, updateId, slot: 'sketches', into} as const
  const job = useJobAt(place) // still there after the panel has been off the screen
  const [busy, setBusy] = useState(false)
  const go = async (list: File[]) => {
    if (kind === 'sketch') {
      if (job && !job.over()) { setBusy(true); return }
      if (!list.length || (before && !(await before()))) return
      setBusy(false)
      startJob({...place, env, phaseId, disclaimer, files: list, plain: deck})
      return
    }
    let added: {id: number; number: number}[] = []
    const files = accept === 'image/*' ? list.filter((f) => f.type.startsWith('image/')) : list
    setSkipped(list.filter((f) => !files.includes(f)).map((f) => f.name))
    if (!files.length || progress || (before && !(await before()))) return
    setFailed([])
    try {
      const r = await uploadQueue(files, {api: env.api, roomId, phaseId, kind, updateId, onProgress: (d, t, name) => setProgress(name ? `${d + 1} of ${t}: ${name}` : '')})
      added = r.added
      setFailed(r.failed)
    } finally {
      setProgress('')
      await onDone?.(added)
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
      {narrow && button ? <div><RButton {...attr} disabled={!!progress} onClick={() => input.current?.click()} style={{minHeight: 44}}>{progress || button}</RButton></div> : <Card {...attr} as="button" type="button" padding={3} onClick={() => input.current?.click()} style={{width: '100%', border: '1px dashed ' + COLOR.ink}}
        >
        <Text size={1} align="center">{progress || idle}</Text>
      </Card>}
      {busy && job && <div data-upload-problem style={{background: COLOR.gray, color: COLOR.ink, padding: 12, fontSize: 15}}>{COPY.upload.busy}</div>}
      {kind === 'sketch' && !job && !into && <UploadResume env={env} roomId={roomId} updateId={updateId} onResume={(rec) => { setBusy(false); startJob({...place, env, phaseId, disclaimer, files: [], resume: rec}) }} />}
      {kind === 'sketch' && job && <UploadPanel key={job.id} deck={deck} job={job} disclaimer={disclaimer} removed={removed} onClose={() => setBusy(false)} />}
      <input ref={input} type="file" accept={accept} multiple hidden onChange={(e) => { go([...(e.currentTarget.files ?? [])]); e.currentTarget.value = '' }} />
      {skipped.length > 0 && (
        <Card data-upload-problem tone="caution" padding={2} border>
          <Text size={1}>Not a picture, so not added: {skipped.join(', ')}.</Text>
        </Card>
      )}
      {failed.length > 0 && (
        <Card data-upload-problem tone="critical" padding={2} border>
          <Stack gap={1}>
            {failed.length === 1 ? (
              <Text size={1} weight="medium">
                {failed[0].name} didn’t go up: {failed[0].error}. Drop it again to retry.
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

/** a tile is picked up anywhere but on its buttons */
export const notAButton = (at: Element) => !at.closest('button, input, label, a')

export function SketchDrop({env, roomId, phaseId, updateId, sent, items, all, into, others, onSend, disclaimer, onChanged, confirmLive, deck}: {
  deck?: boolean
  env: Env; roomId: number; phaseId: number; updateId: number; sent: boolean; items: Item[]; /** every picture of the update, this Media's and the others' */ all: Item[]; into?: string; disclaimer: string
  others: {id: string; label: string}[]; onSend: (numbers: number[], to: string) => unknown
  onChanged: () => Promise<unknown>; confirmLive: () => Promise<boolean>
}) {
  const narrow = useNarrow()
  const drag = useDrag('grid')
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [removed, setRemoved] = useState(0) // how often sketches were removed: the count of the last upload goes with them
  const [found, setFound] = useState<number | null>(null)
  const list = [...items].sort((a, b) => a.number - b.number)
  const order = list.map((i) => i.id)
  const pickedIds = () => order.filter((id) => picked.has(id))
  const reorderTo = async (next: number[]) => {
    try {
      await env.api(`/updates/${updateId}/items/order`, {method: 'POST', json: {itemIds: inSlots(all, next)}})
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
    if (!(await env.sure(deck ? COPY.deck.removeMany.replace('{n}', String(ids.length)) : ask, 'Remove'))) return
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
  const remove = async (i: Item) => {
    if (!(await env.sure(deck ? COPY.deck.remove : `Remove sketch ${i.number}? ${sent ? 'The client sees it at once. ' : ''}Its number is retired, never reused.`, 'Remove'))) return
    try {
      await env.api(`/items/${i.id}`, {method: 'DELETE'})
      setRemoved((n) => n + 1)
      await onChanged()
    } catch (e) { env.onFail(e) }
  }
  return (
    <Stack gap={2}>
      <DropZone deck={deck} env={env} roomId={roomId} phaseId={phaseId} updateId={updateId} kind="sketch" into={into} removed={removed} disclaimer={disclaimer} accept="image/*" attr={{'data-sketch-drop': ''}}
        button={deck ? (list.length ? COPY.deck.morePictures : COPY.deck.addPictures) : list.length ? 'Add more sketches' : 'Add sketches'}
        idle={deck ? (list.length ? COPY.deck.dropMore : COPY.deck.drop) : list.length ? 'Drop more pictures, or click to choose' : 'Drop pictures here, or click to choose. Numbered in filename order; the client gets a smaller, watermarked copy.'}
        before={sent ? confirmLive : undefined} />
      {list.length > 0 && (
        <>
          <div><RButton data-select-toggle aria-pressed={selecting} onClick={() => { setSelecting(!selecting); setFound(null); if (selecting) setPicked(new Set()) }} style={{minHeight: 44}}>{selecting ? COPY.sketchTools.done : deck ? COPY.deck.select : COPY.sketchTools.select}</RButton></div>
          {selecting && <SketchSelectBar count={pickedIds().length} sent={sent} others={others} onSend={(to) => { onSend(list.filter((i) => picked.has(i.id)).map((i) => i.number), to); setPicked(new Set()) }} onSelectText={selectText} onSelectAll={() => setPicked(new Set(order))} onClear={() => setPicked(new Set())}
            onMove={(to) => reorderTo(moveTo(order, pickedIds(), to))} onReverse={() => reorderTo(reverseSelected(order, pickedIds()))} onRemove={removeSelected} onJump={jumpTo} />}
          <div data-sketch-grid style={{display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${narrow ? 96 : 64}px, 1fr))`, gap: 6}}>
            {list.map((i) => (
              <div key={i.id} data-sketch data-number={i.number} title={sent ? `Sketch ${i.number}` : `Sketch ${i.number}: drag to reorder`} {...(picked.has(i.id) ? {'data-selected': ''} : {})} {...(found === i.number ? {'data-found': ''} : {})}
                onClick={selecting ? () => setPicked((p) => { const n = new Set(p); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); return n }) : undefined}
                {...(!sent && !selecting && order.length > 1 ? drag.on(String(i.id), order.map(String), (next) => reorderTo(next.map(Number)), notAButton) : {})}
                style={{position: 'relative', border: picked.has(i.id) ? `3px solid ${COLOR.navy}` : found === i.number ? `3px solid ${COLOR.ink}` : `1px solid ${COLOR.ink}`, cursor: selecting ? 'pointer' : sent ? 'default' : 'grab', background: COLOR.white, userSelect: 'none', WebkitTouchCallout: 'none', ...drag.look(String(i.id))}}>
                <Thumb env={env} path={`/files/${i.number}`} label={`Sketch ${i.number}`} />
                {i.originalSaved === false && <span data-original-waiting style={{position: 'absolute', left: 0, top: 0, right: 0, background: COLOR.white, color: COLOR.ink, border: `1px solid ${COLOR.ink}`, fontFamily: "'Inter Tight', system-ui, sans-serif", fontWeight: 600, fontSize: 11, lineHeight: 1.2, padding: '2px 4px'}}>{COPY.upload.waitingTag}</span>}
                <Flex align="center" style={{position: 'absolute', left: 0, right: 0, bottom: 0, background: COLOR.white}}>
                  <Box flex={1} paddingX={1}><Text size={0} weight="semibold">{i.number}</Text></Box>
                  <RButton small variant="quiet" aria-label={`Remove sketch ${i.number}`} onClick={(e) => { e.stopPropagation(); remove(i) }}><Icon name="close" size={16} /></RButton>
                </Flex>
              </div>
            ))}
          </div>
          <Text size={0} muted>{sent ? 'Sent: the client has seen these numbers, so their order stays.' : selecting ? 'Tap sketches to select them.' : 'Drag to change the order; the numbers follow.'}</Text>
        </>
      )}
    </Stack>
  )
}
