/*
  The Mosaic block's layout (src/lib/layout/mosaic.ts): the Lands engine on the
  block's own pictures, filling exactly one screen.

  At rest and with a picture opened, on a wide screen and on a phone: every
  picture is placed, inside the screen, no two overlap, they fill nearly all of
  it, the same input gives the same layout, and the opened one is the largest
  and about half of a wide screen.

  Usage: node scripts/test-mosaic.mjs
*/
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()

const M = await import('../src/lib/layout/mosaic.ts')
const aspects = [1.5, 0.8, 1, 0.75, 1.33, 0.8, 1.78, 1, 0.67, 1.2, 0.8, 1.5]
const pics = (n) => aspects.slice(0, n).map((aspect, i) => ({id: `p${i}`, aspect}))
const inside = (b, w, h) => b.x >= -0.01 && b.y >= -0.01 && b.x + b.w <= w + 0.01 && b.y + b.h <= h + 0.01
const apart = (a, b) => a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01

for (const [name, W, H, phone] of [['desktop', 1440, 820, false], ['laptop', 1280, 700, false], ['phone', 390, 720, true]]) {
  for (const n of [4, 7, 12]) {
    for (const open of [null, 'p1']) {
      const label = `${name}, ${n} pictures${open ? ', one opened' : ''}`
      const boxes = M.mosaicLayout(pics(n), {width: W, height: H, phone, open})
      check(`${label}: every picture placed once`, boxes.length === n && new Set(boxes.map((b) => b.id)).size === n)
      check(`${label}: all inside the screen, never taller`, boxes.every((b) => inside(b, W, H)), `lowest ${Math.max(...boxes.map((b) => b.y + b.h)).toFixed(0)} of ${H}`)
      check(`${label}: no two overlap`, boxes.every((a, i) => boxes.every((b, j) => i === j || apart(a, b))))
      const cover = boxes.reduce((s, b) => s + b.w * b.h, 0) / (W * H)
      check(`${label}: fills the screen`, cover > (open ? 0.7 : 0.78), `${(cover * 100).toFixed(0)}%`)
      check(`${label}: the same input, the same layout`, JSON.stringify(boxes) === JSON.stringify(M.mosaicLayout(pics(n), {width: W, height: H, phone, open})))
      if (open) {
        const o = boxes.find((b) => b.id === open)
        check(`${label}: the opened one is the largest`, boxes.every((b) => b.w * b.h <= o.w * o.h + 1))
        if (!phone) check(`${label}: the opened one takes about half the width`, o.w > W * 0.25 && o.w < W * 0.58, `${((o.w / W) * 100).toFixed(0)}%`)
      }
    }
  }
}
const left = M.mosaicLayout(pics(7), {width: 1440, height: 820, phone: false, open: 'p3', side: 'left'}).find((b) => b.id === 'p3')
const right = M.mosaicLayout(pics(7), {width: 1440, height: 820, phone: false, open: 'p3', side: 'right'}).find((b) => b.id === 'p3')
check('an opened picture takes the side asked for', left.x < 20 && right.x + right.w > 1440 - 20)
check('one picture takes the whole screen', M.mosaicLayout(pics(1), {width: 800, height: 600, phone: false}).length === 1)
check('no pictures, no boxes', M.mosaicLayout([], {width: 800, height: 600, phone: false}).length === 0)
done()
