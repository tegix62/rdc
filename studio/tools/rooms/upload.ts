/*
  Files into a room, one at a time in filename order (numbers follow the order
  of upload). A failed sketch stops the run: carrying on would give the files
  after it earlier numbers than the one that failed, and a sent update's
  numbers can't be reordered. The result names it and the files not sent, so
  one more drop of those keeps filename order. Mood-board pictures and final
  files carry on past a failure: their order is not a number anyone quotes.
  sketch: downsized and watermarked with the disclaimer; image (a mood-board
  picture): downsized only; file (final artwork): as it is.
*/
import {makeClientVersion} from '../../lib/roomsWatermark'
import type {Env} from './Composer'

export type UploadKind = 'sketch' | 'image' | 'file'

/** Filename order, numbers as numbers: s2 before s10. */
export const byName = (files: Iterable<File>) => [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}))

export async function uploadQueue(
  files: File[],
  opts: {api: Env['api']; roomId: number; phaseId: number; kind: UploadKind; updateId?: number; disclaimer: string; onProgress: (done: number, total: number, name: string) => void},
): Promise<{failed: {name: string; error: string}[]; notSent: string[]; added: {id: number; number: number}[]}> {
  const list = byName(files)
  const failed: {name: string; error: string}[] = []
  const notSent: string[] = []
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
        const c = await makeClientVersion(f, opts.kind === 'sketch' ? {disclaimer: opts.disclaimer} : {watermark: false})
        form.set('client', c.file)
        form.set('width', String(c.width))
        form.set('height', String(c.height))
      }
      const it = await opts.api<{id: number; number: number}>(`/rooms/${opts.roomId}/items`, {method: 'POST', body: form})
      added.push({id: it.id, number: it.number})
    } catch (e) {
      failed.push({name: f.name, error: e instanceof Error ? e.message : String(e)})
      if (opts.kind === 'sketch') { notSent.push(...list.slice(i + 1).map((x) => x.name)); break }
    }
  }
  opts.onProgress(list.length, list.length, '')
  return {failed, notSent, added}
}
