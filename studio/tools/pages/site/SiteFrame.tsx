/*
  PAGES: the page as the site draws it, in a frame of its own so the site's styles and window widths apply. Under the
  rows that are picked and dragged (PageCanvas); it catches no press. `onSizes` is told where everything landed, after
  each drawing and whenever a picture, a font or a player changes a size.
*/
import {useEffect, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {setSiteClient} from './client'
import {drawSections, follow} from './draw'
import {align, hydrate, measure, prepare, put} from './frame'
import type {Sizes, Wrap} from './frame'

export function SiteFrame({sections, layoutSpec, wrap, width, screen, onSizes}: {sections: any[]; layoutSpec?: string; wrap: Wrap; width: number; screen: number; onSizes: (s: Sizes, doc: Document) => void}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const client = useClient({apiVersion: '2024-01-01'})
  setSiteClient(client)
  const [height, setHeight] = useState(screen)
  const told = useRef(onSizes)
  told.current = onSizes
  const turn = useRef(0)
  const again = useRef<() => void>(() => {})
  const last = useRef('')
  again.current = () => {
    const doc = frame.current?.contentDocument
    if (!doc?.getElementById('main-content')) return
    align(doc)
    const sizes = measure(doc)
    const now = JSON.stringify([sizes.height, [...sizes.blocks].map(([k, b]) => [k, b.box, b.head, [...b.items], b.strip, b.paras, b.nothing])])
    if (now === last.current) return
    last.current = now
    setHeight(sizes.height)
    told.current(sizes, doc)
  }
  const source = JSON.stringify([sections, layoutSpec ?? null, wrap, width, screen])
  useEffect(() => {
    const mine = ++turn.current
    const go = async () => {
      const doc = frame.current?.contentDocument
      if (!doc) return
      prepare(doc)
      const followed = await follow(client, sections)
      const html = await drawSections({sections: followed, layoutSpec, where: 'Pages'})
      /* the drawing took a moment: by now the page may have changed, or the frame be gone */
      if (turn.current !== mine || frame.current?.contentDocument !== doc) return
      put(doc, html, wrap, screen)
      hydrate(doc)
      last.current = ''
      again.current()
    }
    void go().catch((e) => console.error('[pages] the page could not be drawn', e))
    return () => { turn.current++ }
  }, [source])
  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!doc) return
    prepare(doc)
    let queued = 0
    const soon = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(() => again.current()) }
    const view = doc.defaultView as any
    const sizes = new view.ResizeObserver(soon)
    sizes.observe(doc.getElementById('main-content')!)
    doc.addEventListener('load', soon, true)
    doc.fonts?.addEventListener?.('loadingdone', soon)
    return () => { cancelAnimationFrame(queued); sizes.disconnect(); doc.removeEventListener('load', soon, true) }
  }, [])
  return <iframe inert ref={frame} data-site title="The page" tabIndex={-1} scrolling="no" style={{position: 'absolute', left: 0, top: 0, width, height, border: 0, zIndex: 0, pointerEvents: 'none', background: 'transparent'}} />
}
