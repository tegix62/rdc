/*
  WORK FROM THE SITE into a Media: Pages' picture chooser, then the same upload as dropped sketches. The pictures come
  in without a watermark unless ticked. Only where the Studio's own data can be read (not the standalone Rooms page).
*/
import {useState} from 'react'
import {createPortal} from 'react-dom'
import {useClient} from 'sanity'
import {cdnSrc, Pictures} from '../pages/Pictures'
import {RButton} from '../button'
import type {Env} from './Composer'
import {useNarrow} from './narrow'
import {Tick} from './Tick'
import {COPY} from './ui/copy'
import {startJob, useJobAt, type Place} from './uploadJob'

/** The site's picture as a file; `at` numbers the names, so they keep the order they were picked in. */
export async function siteFile(id: string, at: number, projectId: string, dataset: string) {
  // no auto=format: the file is stored as it comes. A drawing (svg) is asked for as pixels
  const url = cdnSrc(id, projectId, dataset, 1600)!.replace('&auto=format', id.endsWith('-svg') ? '&fm=png' : '')
  const res = await fetch(url)
  const blob = await res.blob()
  if (!res.ok || !blob.type.startsWith('image/')) throw new Error(String(res.status)) // else the upload would leave it out and say nothing
  return new File([blob], `${String(at + 1).padStart(3, '0')}-${id.split('-')[1]}.${blob.type.split('/')[1]?.split('+')[0] || 'jpg'}`, {type: blob.type})
}

export function FromSite({env, place, phaseId, disclaimer, before, onAdding}: {
  env: Env; place: Place; phaseId: number; disclaimer: string
  /** asked first on a sent update */
  before?: () => Promise<boolean>
  /** the Media had no pictures yet */
  onAdding?: () => unknown
}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const narrow = useNarrow()
  const job = useJobAt(place)
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [mark, setMark] = useState(false)
  const [state, setState] = useState<'' | 'fetching' | 'failed'>('')
  if (typeof client.config !== 'function') return null
  const close = () => { setOpen(false); setPicked([]); setState('') }
  const add = async () => {
    if (state === 'fetching' || (job && !job.over()) || (before && !(await before()))) return
    setState('fetching')
    const {projectId, dataset} = client.config()
    try {
      const files = await Promise.all(picked.map((id, i) => siteFile(id, i, projectId as string, dataset as string)))
      await onAdding?.()
      close()
      // picked here already, so it does not ask a second time
      void startJob({...place, env, phaseId, disclaimer, files, plain: !mark}).start(disclaimer)
    } catch { setState('failed') }
  }
  return (
    <div>
      <RButton data-from-site onClick={() => setOpen(true)}>{COPY.blocks.fromSite}</RButton>
      {open && createPortal(
        <div style={{position: 'fixed', top: 0, right: 0, bottom: 0, width: narrow ? '100%' : 420, zIndex: 10000}}>
          <Pictures phone onClose={close}
            add={{label: state === 'failed' ? COPY.blocks.notFetched : COPY.blocks.addPicked.replace('{n}', String(picked.length)), onPress: () => void add(), more: <Tick data-watermark="" label={COPY.blocks.watermark} on={mark} onChange={setMark} />}}
            list={{of: 'pictures', items: picked.map((id) => ({key: id, id})), onAdd: (id) => setPicked((p) => (p.includes(id) ? p : [...p, id])), onChange: (key, id) => setPicked((p) => p.map((x) => (x === key ? id : x))), onRemove: (key) => setPicked((p) => p.filter((x) => x !== key)), onOrder: setPicked}} />
        </div>, document.body)}
    </div>
  )
}
