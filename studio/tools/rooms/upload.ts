/*
  Files into a room, one at a time in filename order (numbers follow the order
  of upload). A file that fails is named and the rest still go up.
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
): Promise<{failed: {name: string; error: string}[]}> {
  const list = byName(files)
  const failed: {name: string; error: string}[] = []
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
      await opts.api(`/rooms/${opts.roomId}/items`, {method: 'POST', body: form})
    } catch (e) {
      failed.push({name: f.name, error: e instanceof Error ? e.message : String(e)})
    }
  }
  opts.onProgress(list.length, list.length, '')
  return {failed}
}
