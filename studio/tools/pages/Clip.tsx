import {useSyncExternalStore, type ReactNode} from 'react'
import {clipShapes} from '../../../src/lib/video'

/*
  PAGES: a video file with no poster, shown by its own first picture. The file also says its shape (nothing in the
  document does), so once it is read the row takes that shape, as it does on the site.
*/
let read = 0
const watching = new Set<() => void>()
const watch = (f: () => void) => { watching.add(f); return () => { watching.delete(f) } }
/** Goes up when a clip's shape is read: rows are worked out again. */
export const useClips = (): number => useSyncExternalStore(watch, () => read)

export function Clip({src, children}: {src: unknown; /** until its first picture is there */ children?: ReactNode}) {
  return (
    <div data-clip style={{position: 'relative', width: '100%', height: '100%', overflow: 'hidden'}}>
      {children}
      {typeof src === 'string' && /^https:\/\//.test(src) && <video src={`${src}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none'}}
        onLoadedMetadata={(e) => { const v = e.currentTarget, a = v.videoWidth / v.videoHeight; if (a > 0 && clipShapes.get(src) !== a) { clipShapes.set(src, a); read++; watching.forEach((f) => f()) } }} />}
    </div>
  )
}
