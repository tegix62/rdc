/*
  PAGES: Blog's list of posts, drawn as the site draws it (PostCard.astro, 03-blog.css): newest first, the picture beside
  the writing. What is in it is the posts themselves, published ones only.
*/
import {useEffect, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {formatDate} from '../../../src/lib/date'
import {SEP} from '../../../src/lib/plain'
import {readingTime} from '../../../src/lib/readingTime'
import {COLOR, NAVY} from '../look'

const GRAY = '#666666' // the site's own, for a date and what a post says of itself
const TEXT = {font: '400 16px/24px "Gothic A1", sans-serif', color: GRAY, margin: 0} as const
export const POSTS_QUERY = `*[_type == "blogPost" && defined(slug.current) && !(_id in path("drafts.**")) && !(_id in path("versions.**"))] | order(publishedAt desc){_id, title, publishedAt, category, excerpt, "ref": coalesce(thumbnailImage.asset._ref, mainImage.asset._ref), "body": body[]{_type, children[]{text}}}`

export function PostsFace({width, phone, src, onTall}: {width: number; phone: boolean; src: (ref: unknown) => string | null; onTall: (h: number) => void}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [posts, setPosts] = useState<any[] | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const tall = useRef(onTall)
  tall.current = onTall
  useEffect(() => {
    let live = true
    let again: ReturnType<typeof setTimeout> | undefined
    const get = () => { Promise.resolve(client.fetch(POSTS_QUERY)).then((rows: any) => { if (live) setPosts(Array.isArray(rows) ? rows : []) }).catch(() => { if (live) again = setTimeout(get, 3000) }) }
    get()
    return () => { live = false; clearTimeout(again) }
  }, [client])
  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => tall.current(el.offsetHeight)
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const thumb = Math.max(88, Math.min(176, width * 0.22))
  return (
    <div ref={box} data-posts-face style={{display: 'grid', gap: 48, maxWidth: 832, background: COLOR.white}}>
      {posts?.length === 0 && <p style={TEXT}>No posts yet.</p>}
      {(posts ?? []).map((p) => {
        const meta = [formatDate(p.publishedAt), readingTime(p.body), p.category].filter(Boolean).join(SEP)
        const says = p.excerpt ? <p style={{...TEXT, maxWidth: '60ch', gridColumn: phone && p.ref ? '1 / -1' : undefined}}>{p.excerpt}</p> : null
        return (
          <div key={p._id} data-post={p._id} style={{display: 'grid', gridTemplateColumns: p.ref ? `${thumb}px minmax(0, 1fr)` : 'minmax(0, 1fr)', columnGap: 24, rowGap: 16, alignItems: 'start'}}>
            {p.ref && <img src={src(p.ref) ?? undefined} alt="" draggable={false} style={{display: 'block', width: '100%', aspectRatio: '1', objectFit: 'cover', background: COLOR.gray}} />}
            <div>
              <p style={{margin: 0, font: '700 16px/19.2px "Inter Tight Variable", "Inter Tight", sans-serif', letterSpacing: '-0.02em', color: NAVY}}>{p.title}</p>
              {meta && <p style={{...TEXT, marginTop: 5.6}}>{meta}</p>}
              {!phone && says && <div style={{marginTop: 8}}>{says}</div>}
            </div>
            {phone && says}
          </div>
        )
      })}
    </div>
  )
}
