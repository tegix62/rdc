/*
  Posts on a layout: the runtime half of the baseline (browser only).

  The CSS (03-blog.css, "THE BASELINE") puts every vertical measure of a box's
  text on whole baselines, so all its lines keep the rhythm; what it cannot know
  is where, inside a line, a font's baseline falls. That is half the leading
  plus a fraction of the font size, and the fraction is not fixed: browsers
  round a font's ascent and descent to whole pixels at the size in use (Gothic
  A1 measures 0.264em at 18px, 0.240em at 15.65px, 0.298em at large sizes). So,
  as the layout tool's spec asks, it is measured after the fonts load, with an
  inline zero-height probe, and handed to the CSS as --base-body and
  --base-head: the first baseline of a body line and of a heading line, in px
  below the top of their line. Without this script the CSS falls back to the
  large-size fractions, which land within about a pixel.
*/

/** The first baseline of `el`, in px below its top, measured with a probe in `host` (which gives it its styles). */
export function measureBaseline(host: HTMLElement, el: HTMLElement): number {
  el.style.position = 'absolute'
  el.style.visibility = 'hidden'
  el.style.left = '0'
  el.style.top = '0'
  el.style.margin = '0'
  el.textContent = 'H'
  const p = document.createElement('i')
  p.style.cssText = 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0;vertical-align:baseline'
  el.appendChild(p)
  host.appendChild(el)
  const y = p.getBoundingClientRect().bottom - el.getBoundingClientRect().top
  el.remove()
  return y
}

/** Sets --base-body and --base-head on `grid`, measured in `host` with a body line and a heading line made by `make`. */
export function fitPostBaselines(grid: HTMLElement, host: HTMLElement, make: (kind: 'body' | 'head') => HTMLElement): void {
  grid.style.setProperty('--base-body', `${measureBaseline(host, make('body'))}px`)
  grid.style.setProperty('--base-head', `${measureBaseline(host, make('head'))}px`)
}

/** The post page: every layout grid, now, once the fonts are in, and whenever its width (and so its type) changes; and the overlay. */
export function fitPostPage(doc: Document = document): void {
  /* ?baseline on the address draws the baseline over the post (03-blog.css), to be checked by eye */
  const show = new URLSearchParams(doc.defaultView?.location.search ?? '').has('baseline')
  if (show) for (const grid of Array.from(doc.querySelectorAll<HTMLElement>('.layout-post__grid'))) grid.setAttribute('data-baseline', '')
  const fit = () => {
    for (const grid of Array.from(doc.querySelectorAll<HTMLElement>('.layout-post__grid'))) {
      const host = grid.querySelector<HTMLElement>('.prose')
      if (host) fitPostBaselines(grid, host, (kind) => doc.createElement(kind === 'body' ? 'p' : 'h2'))
    }
  }
  fit()
  doc.fonts?.ready.then(fit)
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(fit)
    for (const grid of Array.from(doc.querySelectorAll<HTMLElement>('.layout-post__grid'))) ro.observe(grid)
  }
}
