/*
  Mood-board pictures and final files into a room, one at a time in filename
  order. A failed one does not stop the run: their order is not a number anyone
  quotes. image (a mood-board picture): downsized only; file (final artwork):
  as it is. Sketches go up through UploadPanel (uploadBatch.ts).
*/
import {makeClientVersion} from '../../lib/roomsWatermark'
import type {Env} from './Composer'

export type UploadKind = 'image' | 'file'

import {byName} from './uploadBatch'

export async function uploadQueue(
  files: File[],
  opts: {api: Env['api']; roomId: number; phaseId: number; kind: UploadKind; updateId?: number; onProgress: (done: number, total: number, name: string) => void},
): Promise<{failed: {name: string; error: string}[]; added: {id: number; number: number}[]}> {
  const list = byName(files)
  const failed: {name: string; error: string}[] = []
  const added: {id: number; number: number}[] = []
  for (let i = 0; i < list.length; i++) {
    const f = list[i]
    opts.onProgress(i, list.length, f.name)
    try {
      const form = new FormData()
      form.set('phaseId', String(opts.phaseId))
      form.set('kind', opts.kind)
      form.set('original', f)
      if (opts.updateId != null) form.set('updateId', String(opts.updateId))
      if (opts.kind === 'file') form.set('caption', f.name)
      else {
        const c = await makeClientVersion(f, {watermark: false})
        form.set('client', c.file)
        form.set('width', String(c.width))
        form.set('height', String(c.height))
      }
      const it = await opts.api<{id: number; number: number}>(`/rooms/${opts.roomId}/items`, {method: 'POST', body: form})
      added.push({id: it.id, number: it.number})
    } catch (e) {
      failed.push({name: f.name, error: e instanceof Error ? e.message : String(e)})
    }
  }
  opts.onProgress(list.length, list.length, '')
  return {failed, added}
}
