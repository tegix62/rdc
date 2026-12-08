/* Stand-in pictures for the demo: procedural "sketches" and moodboard swatches, so tiles read as work, not boxes. */

function rng(seed: number) {
  let s = seed * 9301 + 49297
  return () => (s = (s * 9301 + 49297) % 233280) / 233280
}

const toBlob = (c: HTMLCanvasElement, type = 'image/png') => new Promise<Blob>((res) => c.toBlob((b) => res(b!), type, 0.85))

export async function sketchFile(seed: number, size = 900): Promise<File> {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  const r = rng(seed)
  ctx.fillStyle = '#fbfbf8'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = '#2a2a2a'
  ctx.lineCap = 'round'
  ctx.lineWidth = size / 140
  const cx = size / 2, cy = size / 2, R = size * (0.26 + r() * 0.08), shape = seed % 4
  const jit = (v: number) => v + (r() - 0.5) * size * 0.012
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath()
    if (shape === 0) for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.2) { const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R; a ? ctx.lineTo(jit(x), jit(y)) : ctx.moveTo(jit(x), jit(y)) }
    else if (shape === 1) { ctx.moveTo(jit(cx - R), jit(cy - R * 0.7)); ctx.lineTo(jit(cx + R), jit(cy - R * 0.7)); ctx.lineTo(jit(cx + R * 0.85), jit(cy + R * 0.8)); ctx.lineTo(jit(cx - R * 0.85), jit(cy + R * 0.8)); ctx.closePath() }
    else if (shape === 2) { ctx.moveTo(jit(cx - R), jit(cy + R * 0.4)); ctx.quadraticCurveTo(jit(cx), jit(cy - R * 1.3), jit(cx + R), jit(cy + R * 0.4)); ctx.lineTo(jit(cx - R), jit(cy + R * 0.4)) }
    else { ctx.moveTo(jit(cx), jit(cy - R)); ctx.lineTo(jit(cx + R), jit(cy)); ctx.lineTo(jit(cx), jit(cy + R)); ctx.lineTo(jit(cx - R), jit(cy)); ctx.closePath() }
    ctx.stroke()
  }
  ctx.font = `700 ${size * 0.12}px Arial, sans-serif`
  ctx.fillStyle = '#2a2a2a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((r() - 0.5) * 0.12)
  ctx.fillText(['HALFMOON', 'HM', 'HALF·MOON', 'H☾M'][seed % 4], 0, 0)
  ctx.restore()
  return new File([await toBlob(c)], `scan-${String(seed).padStart(2, '0')}.png`, {type: 'image/png'})
}

const MOOD = ['#7a2e1f', '#c9a24a', '#2f4a3a', '#b5b0a1', '#1f2c4c', '#d36c3b', '#8c6f4e', '#e4d9bf', '#40302a']

export async function moodBlob(seed: number, w = 700, h = 700): Promise<Blob> {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const r = rng(seed + 77)
  ctx.fillStyle = MOOD[seed % MOOD.length]
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = MOOD[(seed * 3 + 2) % MOOD.length]
  const k = seed % 3
  if (k === 0) { ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.3, 0, 7); ctx.fill() }
  else if (k === 1) for (let i = 0; i < 4; i++) ctx.fillRect(0, h * (0.15 + i * 0.2), w, h * 0.07)
  else { ctx.fillRect(w * 0.18, h * 0.22, w * 0.64, h * 0.56); ctx.fillStyle = MOOD[(seed + 4) % MOOD.length]; ctx.font = `700 ${h * 0.14}px Arial, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(['FINE', 'ROAST', '1952', 'CO.'][seed % 4], w / 2, h * 0.56) }
  ctx.globalAlpha = 0.08
  for (let i = 0; i < 900; i++) { ctx.fillStyle = r() > 0.5 ? '#000' : '#fff'; ctx.fillRect(r() * w, r() * h, 1.5, 1.5) }
  return toBlob(c, 'image/jpeg')
}

export async function textFile(name: string, body: string, type = 'image/svg+xml'): Promise<File> {
  return new File([body], name, {type})
}

/* A plain labelled placeholder, for the fully filled sample room. */
export async function blankFile(n: number, label: string, size = 600): Promise<File> {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  ctx.fillStyle = n % 2 ? '#eeeeea' : '#e4e4df'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = '#c9c9c2'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(size, size); ctx.moveTo(size, 0); ctx.lineTo(0, size); ctx.stroke()
  ctx.fillStyle = '#8a8a84'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${size * 0.05}px Arial, sans-serif`
  ctx.fillText(label.toUpperCase(), size / 2, size / 2)
  return new File([await toBlob(c)], `placeholder-${String(n).padStart(2, '0')}.png`, {type: 'image/png'})
}
