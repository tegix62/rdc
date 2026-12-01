/*
  Pictures for the row miniature, built from references alone: an image
  reference carries its own size and format (`image-<hash>-<w>x<h>-<ext>`),
  so neither a URL nor an aspect needs a query.
*/
import {fileRefToUrl} from '../VideoPosterPicker'

const IMAGE_REF = /^image-([a-f0-9]+)-(\d+)x(\d+)-(\w+)$/

export function imageAspect(source: any): number | null {
  const m = IMAGE_REF.exec(source?.asset?._ref ?? '')
  return m ? Number(m[2]) / Number(m[3]) : null
}

export function imageUrl(source: any, projectId: string, dataset: string, width = 400): string | null {
  const m = IMAGE_REF.exec(source?.asset?._ref ?? '')
  if (!m) return null
  return `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}x${m[3]}.${m[4]}?w=${width}&fit=max&auto=format`
}

/** The aspect the site itself would use for an item, or null when unknown. */
export function itemAspect(item: any): number | null {
  if (item?._type === 'mediaVideo') return imageAspect(item.videoPoster)
  if (item?._type === 'mediaImage') return imageAspect(item.image)
  return null
}

export type VideoStill =
  | {kind: 'image'; url: string}
  | {kind: 'frame'; url: string}
  | {kind: 'none'; label: string}

/*
  What to show for a video. Its poster first; with none, the video's own first
  frame (a muted <video> seeked to 0.1s - nothing is uploaded or saved);
  YouTube's still for a YouTube link; otherwise a label.
*/
export function videoStill(item: any, projectId: string, dataset: string): VideoStill {
  const poster = imageUrl(item?.videoPoster, projectId, dataset)
  if (poster) return {kind: 'image', url: poster}
  const file = item?.videoSrc || (item?.videoFile?.asset?._ref && fileRefToUrl(item.videoFile.asset._ref, projectId, dataset))
  if (file) return {kind: 'frame', url: `${file}#t=0.1`}
  const yt = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/.exec(item?.url ?? '')
  if (yt) return {kind: 'image', url: `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`}
  return {kind: 'none', label: item?.url ? 'Video link' : 'Video'}
}
