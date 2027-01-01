/* The trial's editing layer: the site's drawing in a frame, and picking, typing and dragging done on top of it. */
const W = window as any
export async function start(frame: HTMLIFrameElement, kind: 'whole' | 'post', model: any, field: 'sections' | 'body') {
  const doc = frame.contentDocument!, host = doc.getElementById('host')!
  let undo: any[] = [], picked: string | null = null, typing: HTMLElement | null = null
  const list = () => model[field] as any[]
  const html = () => kind === 'whole' ? W.draw('whole', {sections: list(), where: model.where, layoutSpec: model.layoutSpec})
    : W.draw('post', {layout: W.lib.parsePostLayout(model.layoutSpec), body: W.lib.withHeader(list(), model.mainImage, model.title, W.lib.parsePostLayout(model.layoutSpec)), where: model.where})
  const units = () => [...(kind === 'whole' ? host.children : host.querySelectorAll('.layout-post__cell'))].filter((e) => !/SCRIPT|STYLE/.test(e.tagName)) as HTMLElement[]
  const redraw = async () => {
    const h = await html(); host.innerHTML = h; host.querySelectorAll('script').forEach((s) => s.remove())
    units().forEach((u, i) => { u.dataset.unit = String(i); if (kind === 'whole') u.dataset.key = list()[i]?._key })
    mark()
  }
  const mark = () => units().forEach((u) => { u.style.outline = u.dataset.key && u.dataset.key === picked ? '2px solid #002885' : '' })
  const change = async (fn: () => void) => { undo.push(JSON.parse(JSON.stringify(list()))); fn(); await redraw() }
  const blockOf = (el: HTMLElement) => {
    const words = (s: string) => s.replace(/[\s\u00a0\u00ad]+/g, ' ').trim(), t = words(el.textContent!)
    const find = (o: any): any => Array.isArray(o) ? o.map(find).find(Boolean) : o && typeof o === 'object' ? (o._type === 'block' && o.children && words(o.children.map((c: any) => c.text).join('')) === t ? o : Object.values(o).map(find).find(Boolean)) : null
    return find(list())
  }
  doc.addEventListener('click', (e) => {
    const t = e.target as HTMLElement; e.preventDefault(); if (typing?.contains(t)) return
    const p = t.closest('.prose p, .prose h2, .prose h3, .media-row__text p') as HTMLElement | null, b = p && blockOf(p)
    if (p && b) { typing = p; p.contentEditable = 'plaintext-only'; p.focus()
      p.addEventListener('blur', async () => { const v = p.innerText.replace(/\n$/, ''); typing = null; await change(() => { b.children = [{...b.children[0], text: v}] }) }, {once: true}); return }
    picked = (t.closest('[data-key]') as HTMLElement | null)?.dataset.key ?? null; mark()
  }, true)
  doc.addEventListener('pointerdown', (e) => {
    const u = (e.target as HTMLElement).closest('[data-key]') as HTMLElement | null; if (!u || u.dataset.key !== picked || typing) return
    e.preventDefault(); const key = u.dataset.key!, was = JSON.parse(JSON.stringify(list())); let busy = false, moved = false
    const move = async (ev: PointerEvent) => { if (busy) return; const at = units().find((x) => { const r = x.getBoundingClientRect(); return ev.clientY >= r.top && ev.clientY <= r.bottom }); if (!at || !at.dataset.key || at.dataset.key === key) return
      const l = list(), i = l.findIndex((x) => x._key === key), j = l.findIndex((x) => x._key === at.dataset.key); busy = true; moved = true; const t0 = performance.now(); l.splice(j, 0, ...l.splice(i, 1)); await redraw(); W.__drag = [...(W.__drag ?? []), performance.now() - t0]; busy = false }
    const up = () => { doc.removeEventListener('pointermove', move as any); doc.removeEventListener('pointerup', up); if (moved) undo.push(was) }
    doc.addEventListener('pointermove', move as any); doc.addEventListener('pointerup', up)
  }, true)
  W.__undo = async () => { const l = undo.pop(); if (l) { model[field] = l; await redraw() } }
  W.__order = () => list().map((x) => x._key)
  await redraw()
}
;(window as any).startTrial = start
