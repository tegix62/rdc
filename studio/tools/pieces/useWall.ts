/*
  PIECES: what the wall holds, read when the tool opens and again when something in it changes. Reading writes nothing.
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {IN_USE_QUERY, type Asset} from '../../lib/altText'
import {PIECES_QUERY} from '../../lib/pieces'
import {AGAIN, say} from '../pages/saving'

export type Wall = {pieces: any[]; projects: any[]}

export function useWall() {
  const client = useClient({apiVersion: '2024-01-01'})
  const [wall, setWall] = useState<Wall | null>(null)
  const [assets, setAssets] = useState<Asset[] | null>(null)
  const reads = useRef({wall: 0, assets: 0}) // only the latest read lands
  const reload = useCallback(async () => {
    const n = ++reads.current.wall
    const next = (await client.fetch(PIECES_QUERY)) as Wall
    if (n === reads.current.wall) setWall(next)
  }, [client])
  /* every picture against every document: asked for less often than the wall */
  const reloadAssets = useCallback(async () => {
    const n = ++reads.current.assets
    const next = (await client.fetch(IN_USE_QUERY)) as Asset[]
    if (n === reads.current.assets) setAssets(next)
  }, [client])

  useEffect(() => {
    let live = true
    let soon: ReturnType<typeof setTimeout> | undefined, later: ReturnType<typeof setTimeout> | undefined, again: ReturnType<typeof setTimeout> | undefined
    const load = () => {
      clearTimeout(again)
      /* said, not shown as an empty wall: that would invite adding what is there already */
      Promise.all([reload(), reloadAssets()]).catch(() => { if (live) { say('Pieces did not load. Trying again'); again = setTimeout(load, AGAIN) } })
    }
    load()
    const sub = (client as any).listen?.(`*[_type in ["caseStudy", "page", "blogPost"]]`, {}, {visibility: 'query', includeResult: false})?.subscribe?.({
      next: () => {
        clearTimeout(soon); clearTimeout(later)
        soon = setTimeout(() => { reload().catch(() => {}) }, 300)
        later = setTimeout(() => { reloadAssets().catch(() => {}) }, 2000)
      },
      error: () => {},
    })
    return () => { live = false; clearTimeout(soon); clearTimeout(later); clearTimeout(again); sub?.unsubscribe?.() }
  }, [client, reload, reloadAssets])

  return {wall, assets, reload, reloadAssets}
}
