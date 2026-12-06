/*
  Baseline fitting (browser only). Everything in a layout sits on whole units
  of leading; this puts the first baseline of every [data-fit] element on the
  same grid lines the body text's baselines fall on, by shifting the element
  a fraction of a unit. The fraction is measured, never computed from font
  metrics: an inline zero-height probe sits on the first baseline.

  Call `calibrate` after document.fonts.ready (a late font changes the
  answer), then `fitBaselines`.
*/

const mod = (n: number, m: number) => ((n % m) + m) % m

function probe(): HTMLElement {
  const p = document.createElement('i')
  p.style.cssText = 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0'
  return p
}

/** The element that holds the first line of text: the deepest first block child. */
function firstLineHost(el: HTMLElement): HTMLElement {
  let t = el
  for (;;) {
    const c = t.firstElementChild as HTMLElement | null
    if (!c) return t
    const d = getComputedStyle(c).display
    if (d === 'inline' || d === 'inline-block') return t
    t = c
  }
}

/** Baseline of the first line, in CSS px below the element's top edge. */
function firstBaseline(el: HTMLElement, scale: number): number {
  const host = firstLineHost(el)
  const p = probe()
  host.insertBefore(p, host.firstChild)
  const y = (p.getBoundingClientRect().bottom - el.getBoundingClientRect().top) / scale
  p.remove()
  return y
}

/** Where the body text's baseline sits inside its line box, reduced mod unitPx. `root` carries the body font and leading. */
export function calibrate(root: HTMLElement, unitPx: number): number {
  const s = document.createElement('div')
  s.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;width:100px;font:inherit;line-height:inherit;margin:0;padding:0'
  s.textContent = 'H'
  root.appendChild(s)
  const y = firstBaseline(s, 1)
  s.remove()
  return mod(y, unitPx)
}

/** Shift each [data-fit] element so its first baseline lands on a body baseline line (within +/- unit/2). */
export function fitBaselines(root: HTMLElement, unitPx: number, offset: number, scale: number): void {
  const rootTop = root.getBoundingClientRect().top
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-fit]'))) {
    const absolute = getComputedStyle(el).position === 'absolute'
    if (el.dataset.fitBase === undefined) el.dataset.fitBase = absolute ? String(el.offsetTop) : '0'
    const base = Number(el.dataset.fitBase)
    el.style.top = `${base}px`
    if (!absolute) el.style.position = 'relative'
    const baselineY = (el.getBoundingClientRect().top - rootTop) / scale + firstBaseline(el, scale)
    const off = mod(baselineY - offset, unitPx)
    const shift = off <= unitPx / 2 ? -off : unitPx - off
    el.style.top = `${base + shift}px`
  }
}

/*
  The baseline guide lines (render's [data-baseline] layer) are drawn from
  the top of each unit, but text sits on the baseline `offset` px down its
  line. Move the lines so each one's bottom edge is a baseline.
*/
export function placeBaselineGuides(root: HTMLElement, unitPx: number, offset: number): void {
  const y = mod(offset - 1, unitPx)
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-baseline]'))) el.style.backgroundPosition = `0 ${y}px`
}
