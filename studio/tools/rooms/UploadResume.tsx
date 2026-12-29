/*
  Board 15 "welcome back": a batch was left on this device (the tab closed, the phone locked) with originals still to
  save. Shows what is in the room and what waits, and offers Resume. Not now hides it for this visit only.
*/
import {useEffect, useState} from 'react'
import type {Env} from './Composer'
import {safeStore, type QueueRecord, type QueueStore} from './deviceQueue'
import {inHand} from './uploadJob'
import {RButton} from '../button'
import {COPY} from './ui/copy'
import {COLOR, FONT} from '../look'

const U = COPY.upload
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''))

export function UploadResume({env, roomId, updateId, onResume}: {env: Env; roomId: number; updateId?: number; onResume: (r: QueueRecord) => void}) {
  const [rec, setRec] = useState<{r: QueueRecord; inRoom: number; waiting: number; notUp: number; store: QueueStore} | null>(null)
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const {store} = await safeStore()
        const mine = (await store.all()).filter((r) => r.roomId === roomId && (r.updateId == null || updateId == null || r.updateId === updateId) && !inHand(r.id))
        if (!mine.length || !live) return
        const room = await env.api<{items: {uploadKey: string | null; originalSaved: boolean; deleted?: number}[]}>(`/rooms/${roomId}`)
        // the newest batch that still has something to save (an older one is not hidden behind a finished one)
        for (const r of mine.sort((a, b) => b.createdAt - a.createdAt)) {
          const keys = new Set(r.files.map((f) => f.key))
          const found = room.items.filter((i) => i.uploadKey && keys.has(i.uploadKey) && !i.deleted)
          const waiting = found.filter((i) => !i.originalSaved).length
          const notUp = r.files.length - found.length
          if (waiting + notUp > 0) { if (live) setRec({r, inRoom: found.length, waiting, notUp, store}); return }
        }
      } catch { /* nothing to offer */ }
    })()
    return () => { live = false }
  }, [env, roomId, updateId])
  if (!rec || hidden || inHand(rec.r.id)) return null
  return (
    <div data-upload-return style={{background: COLOR.gray, color: COLOR.ink, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, fontFamily: FONT.body}}>
      <b style={{fontFamily: FONT.head, fontSize: 16}}>{U.returnHead}</b>
      <p style={{margin: 0, fontSize: 15, lineHeight: 1.4}}>{rec.inRoom > 0 ? fill(U.returnBody, {a: rec.inRoom, c: rec.waiting}) : fill(U.returnBodyNone, {c: rec.notUp})}{rec.inRoom > 0 && rec.notUp > 0 ? ` ${fill(U.returnMore, {n: rec.notUp})}` : ''}</p>
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
        <RButton data-upload-return-resume variant="primary" onClick={() => onResume(rec.r)} style={{minHeight: 44}}>{U.resume}</RButton>
        <RButton data-upload-return-discard variant="quiet" onClick={async () => { if (await env.sure(U.discardAsk, U.discard)) { try { await rec.store.remove(rec.r.id) } catch { /* already gone */ } setHidden(true) } }} style={{minHeight: 44}}>{U.discard}</RButton>
        <RButton data-upload-return-later onClick={() => setHidden(true)} style={{minHeight: 44}}>{U.notNow}</RButton>
      </div>
    </div>
  )
}
