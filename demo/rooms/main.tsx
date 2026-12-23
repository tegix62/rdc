/*
  ROOMS DEMO: the real room page and the real Studio Rooms tool, side by
  side over one fake backend (backend.ts), so what Chris does in the tool
  shows up in the client's room. Built into one HTML file by
  scripts/build-rooms-demo.mjs.
*/
import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import {ThemeProvider, LayerProvider, Card} from '@sanity/ui'
import {buildTheme} from '@sanity/ui/theme'
import {startRoom} from '../../src/scripts/room/room'
import {roomsTool} from '../../studio/tools/RoomsTool'
import {StudioLook} from '../../studio/components/StudioLook'
import {SITE, demoFetch, moodUrl, setOnEmail, setViewer, start, tokens} from './backend'

const bar = document.getElementById('bar')!
const clientEl = document.getElementById('client')!
const studioEl = document.getElementById('studio')!
const toastEl = document.getElementById('demo-toast')!

let view: 'client' | 'studio' = 'client'
let slug = 'sample-co'
let person = 'Casey'
let studioKey = 0

const ROOMS = [
  {slug: 'sample-co', label: 'Sample · every phase filled'},
  {slug: 'halfmoon-coffee', label: 'Halfmoon Coffee · active'},
  {slug: 'northline-supply', label: 'Northline Supply · before signing'},
  {slug: 'gristmill-bakery', label: 'Gristmill Bakery · closed'},
]

let toastTimer = 0
function notice(t: string) {
  toastEl.textContent = t
  toastEl.hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), 3200)
}
setOnEmail((s) => notice(`Email to Chris: “${s}”`))

/* <img src="/for/..."> and pitch images don't go through fetch: swap in blob URLs from the fake backend. */
const blobs = new Map<string, Promise<string>>()
function srcFor(src: string): Promise<string> | null {
  if (src.startsWith('demo:mood:')) return moodUrl(Number(src.slice(10).split('?')[0]))
  if (!src.startsWith('/for/')) return null
  if (!blobs.has(src)) blobs.set(src, demoFetch(SITE + src).then(async (r) => URL.createObjectURL(await r.blob())))
  return blobs.get(src)!
}
function fixImages(root: ParentNode) {
  root.querySelectorAll<HTMLIFrameElement>('.vid iframe, .pvid iframe').forEach((f) => {
    const ph = document.createElement('div')
    ph.className = 'demo-loom'
    ph.textContent = `${f.title.replace(/^Video: /, '')} · the Loom video plays here`
    f.replaceWith(ph)
  })
  root.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const raw = img.getAttribute('src') || ''
    const p = srcFor(raw)
    if (!p) return
    img.removeAttribute('src')
    img.dataset.demoSrc = raw
    p.then((u) => (img.src = u))
  })
}
new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n instanceof Element && fixImages(n.parentNode || n)))).observe(document.body, {childList: true, subtree: true})

/* Downloads and site links inside the room. */
document.addEventListener('click', async (e) => {
  const a = (e.target as HTMLElement).closest('a')
  if (!a || !clientEl.contains(a)) return
  const href = a.getAttribute('href') || ''
  if (href.startsWith('/for/')) {
    e.preventDefault()
    // The demo can't save files (the page it is shown in blocks downloads); the real site does.
    const r = await demoFetch(SITE + href)
    if (!r.ok) return notice((await r.text()) || 'Not available.')
    const cd = r.headers.get('content-disposition') || ''
    const name = decodeURIComponent(cd.match(/filename\*=UTF-8''([^;]+)/)?.[1] || cd.match(/filename="([^"]+)"/)?.[1] || href.split('/').pop()!)
    const size = (await r.blob()).size
    notice(`On the site this downloads ${name} (${size < 1024 ? size + ' B' : Math.round(size / 1024) + ' KB'})`)
  } else if (href.startsWith('/')) {
    e.preventDefault()
    notice(`On the site this opens ${href}`)
  }
})

function seg(name: string, opts: {value: string; label: string}[], current: string) {
  return `<div class="seg" role="group" aria-label="${name}">${opts
    .map((o) => `<button data-${name}="${o.value}" aria-pressed="${o.value === current}">${o.label}</button>`)
    .join('')}</div>`
}

function paintBar() {
  const people = Object.keys(tokens[slug] || {})
  bar.innerHTML = `<b>Rooms demo</b>${seg('view', [{value: 'client', label: 'What the client sees'}, {value: 'studio', label: 'Your Studio: Rooms'}], view)}${
    view !== 'studio'
      ? seg('room', ROOMS.map((r) => ({value: r.slug, label: r.label})), slug) + (view === 'client' && people.length > 1 ? seg('person', people.map((p) => ({value: p, label: `as ${p}`})), person) : '')
      : ''
  }<span class="hint">Sample data, runs entirely in this page. Resets on reload.</span>`
}

function paint() {
  paintBar()
  clientEl.hidden = view === 'studio'
  studioEl.hidden = view !== 'studio'
  if (view !== 'studio') {
    setViewer({slug, person})
    clientEl.innerHTML = `<header class="demo-site"><span class="wm">Rumeau<br>Design Co</span><nav><a href="/portfolio">Portfolio</a><a href="/about">About</a><a href="/contact" class="demo-contact">Contact</a></nav></header><div class="room" id="room"></div><footer class="demo-foot">Private room · not listed or indexed · /for/${slug}</footer>`
    // On the site, opening /for/<slug> is what records the visit (and emails Chris on a first view); the demo does the same.
    demoFetch(`${SITE}/for/${slug}`).finally(() => startRoom(document.getElementById('room')!, {base: `/for/${slug}`}))
  } else {
    studioKey++
    studio.render(<Studio key={studioKey} />)
  }
}

bar.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  if (b.dataset.view) view = b.dataset.view as any
  if (b.dataset.room) {
    slug = b.dataset.room
    person = Object.keys(tokens[slug] || {})[0]
  }
  if (b.dataset.person) person = b.dataset.person
  paint()
})

/* Opens any room, a new one too, as the person whose link was copied (test-rooms-send.mjs). */
;(window as any).__openAsClient = (link: string) => {
  const u = new URL(link, SITE)
  slug = u.pathname.split('/')[2]
  person = 'Client'
  tokens[slug] = {[person]: u.searchParams.get('k') || ''}
  view = 'client'
  paint()
}

const theme = buildTheme()
const Tool = roomsTool.component
function Studio() {
  const [k] = useState(0)
  return (
    <ThemeProvider theme={theme}>
      <LayerProvider>
        <Card style={{height: '100%'}} key={k}>
          <StudioLook {...({renderDefault: () => <Tool />} as any)} />
        </Card>
      </LayerProvider>
    </ThemeProvider>
  )
}
const studio = createRoot(studioEl)

start((t) => (clientEl.innerHTML = `<div class="room"><div class="room-deadend">${t}</div></div>`))
  .then(paint)
  .catch((e) => {
    clientEl.innerHTML = `<div class="room"><div class="room-deadend">The demo didn’t start: ${String(e?.message || e)}</div></div>`
    console.error(e)
  })
