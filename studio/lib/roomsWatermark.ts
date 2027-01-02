/*
  THE CLIENT VERSION OF A SKETCH, made in the browser at upload (rooms spec,
  "Watermarking and downsizing"): longest side capped, a watermark tiled
  across, the disclaimer on a strip beneath. The original goes up untouched
  beside it; clients only ever get this one.

  STAND-IN WATERMARK. Chris supplies the real mark later; until then it is
  his company name in small type, tiled at low opacity. Swap drawMark() when
  his arrives.
*/

export const DEFAULT_DISCLAIMER =
  'Work in progress. Property of Rumeau Design Co. For internal process review only; not a final deliverable.'
export const MAX_SIDE = 1600

const seeThrough = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const px = ctx.getImageData(0, 0, w, h).data
  for (let i = 3; i < px.length; i += 4) if (px[i] < 255) return true
  return false
}

function drawMark(ctx: CanvasRenderingContext2D, w: number, h: number, text: string) {
  const size = Math.max(12, Math.round(Math.max(w, h) * 0.018))
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h) // the mark stays on the picture, off the disclaimer strip
  ctx.clip()
  ctx.globalAlpha = 0.14
  ctx.fillStyle = '#002885'
  ctx.font = `600 ${size}px "Inter Tight", Arial, sans-serif`
  ctx.translate(w / 2, h / 2)
  ctx.rotate(-0.5)
  const stepX = ctx.measureText(text).width + size * 3
  const stepY = size * 4.5
  const R = Math.hypot(w, h)
  for (let y = -R; y < R; y += stepY) {
    const offset = (Math.round(y / stepY) % 2) * (stepX / 2)
    for (let x = -R - offset; x < R; x += stepX) ctx.fillText(text, x, y)
  }
  ctx.restore()
}

/* Wraps the disclaimer to the image width; returns the lines. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > max && line) {
      out.push(line)
      line = word
    } else line = next
  }
  if (line) out.push(line)
  return out
}

/** The client's copy of a sketch, with its own pixel size (disclaimer strip included) for the deck's layout. watermark: false (mood-board pictures, and work picked from the site) only downsizes. */
export async function makeClientVersion(file: File, opts: {disclaimer?: string; mark?: string; watermark?: boolean} = {}): Promise<{file: File; width: number; height: number}> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const pad = Math.round(Math.max(10, w * 0.015))
  const fontSize = Math.max(11, Math.round(w * 0.014))

  if (opts.watermark === false) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')!
    ctx.drawImage(bmp, 0, 0, w, h)
    bmp.close()
    // a see-through picture stays one: never a jpg, which has no clear. A browser that cannot write webp gives a png
    const type = file.type !== 'image/jpeg' && seeThrough(ctx, w, h) ? 'image/webp' : 'image/jpeg'
    const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode'))), type, 0.85))
    const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1]
    return {file: new File([blob], `${file.name.replace(/\.[^.]+$/, '')}-client.${ext}`, {type: blob.type}), width: w, height: h}
  }
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = `400 ${fontSize}px Arial, sans-serif`
  const lines = wrap(measure, opts.disclaimer || DEFAULT_DISCLAIMER, w - pad * 2)
  const strip = lines.length * fontSize * 1.35 + pad * 1.4

  const c = document.createElement('canvas')
  c.width = w
  c.height = Math.round(h + strip)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(bmp, 0, 0, w, h)
  drawMark(ctx, w, h, opts.mark || 'RUMEAU DESIGN CO · INTERNAL')
  ctx.fillStyle = '#666666'
  ctx.font = `400 ${fontSize}px Arial, sans-serif`
  ctx.textBaseline = 'top'
  lines.forEach((l, i) => ctx.fillText(l, pad, h + pad * 0.7 + i * fontSize * 1.35))
  bmp.close()

  const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode'))), 'image/jpeg', 0.85))
  return {file: new File([blob], file.name.replace(/\.[^.]+$/, '') + '-client.jpg', {type: 'image/jpeg'}), width: c.width, height: c.height}
}
