/*
  The mix (src/lib/layout/mixSet.ts): how many pictures go on each page, and how they sit there. Whole pictures, in
  order, filling the page, a different way for most seeds and always the same way for one.
*/
import {mixSplit, mixFit, mixGround} from '../src/lib/layout/mixSet.ts'
import {checker} from './lib/check.mjs'

const {check, done} = checker()

const W = 58, H = 28, GAP = 1
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e
const sets = {
  squares: (n) => Array.from({length: n}, () => ({ratio: 1})),
  phone: (n) => Array.from({length: n}, () => ({ratio: 0.75})),
  mixed: (n) => Array.from({length: n}, (_, i) => ({ratio: [1, 1.5, 0.7, 1.78, 0.8, 1.33][i % 6]})),
}

for (const n of [1, 2, 3, 7, 8, 24, 61, 200, 300]) for (let s = 1; s <= 20; s++) {
  const sp = mixSplit(n, s)
  const bad = sp.reduce((a, b) => a + b, 0) !== n || sp.some((k) => k < 1 || !Number.isInteger(k))
  if (bad) check(`split ${n} seed ${s}`, false, sp.join())
}
check('a split holds every picture once', true)
check('no pictures, no pages', mixSplit(0, 3).length === 0)
check('a small set is at most 6 to a page', Array.from({length: 50}, (_, s) => mixSplit(20, s + 1)).every((sp) => Math.max(...sp) <= 6))
check('200 pictures are at most 24 pages', Array.from({length: 50}, (_, s) => mixSplit(200, s + 1)).every((sp) => sp.length <= 24))
check('a page of three or more never leaves one picture over', Array.from({length: 300}, (_, s) => mixSplit(5 + (s % 30), s + 1)).every((sp) => !(sp.at(-1) === 1 && sp.at(-2) > 2)))
check('a picture too narrow to fill a page is never alone on one', Array.from({length: 400}, (_, s) => mixSplit(2 + (s % 30), s + 1, () => false)).every((sp, s) => !sp.includes(1) && sp.reduce((a, b) => a + b, 0) === 2 + (s % 30)))
check('8 pictures are split in several ways', new Set(Array.from({length: 30}, (_, s) => mixSplit(8, s + 1).join())).size >= 6)

let whole = true, inBox = true, order = true, apart = true, small = 1e9, thin = 1e9
for (const [, make] of Object.entries(sets)) for (const n of [1, 2, 3, 4, 5, 6, 9, 12, 16]) for (let s = 1; s <= 40; s++) {
  const t = make(n), q = mixFit(t, W, H, GAP, s)
  order &&= q.length === n && q.every((x, i) => x.i === i)
  whole &&= q.every((x) => near(x.w / x.h, t[x.i].ratio, 1e-3))
  inBox &&= q.every((x) => x.x >= -1e-6 && x.y >= -1e-6 && x.x + x.w <= W + 1e-6 && x.y + x.h <= H + 1e-6)
  apart &&= q.every((a, i) => q.every((b, j) => j <= i || a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6))
  if (n <= 6) small = Math.min(small, ...q.map((x) => Math.min(x.w, x.h)))
  const bw = Math.max(...q.map((x) => x.x + x.w)) - Math.min(...q.map((x) => x.x)), bh = Math.max(...q.map((x) => x.y + x.h)) - Math.min(...q.map((x) => x.y))
  thin = Math.min(thin, Math.max(bw / W, bh / H))
}
check('every picture is there, in order', order)
check('every picture keeps its shape: never cropped or stretched', whole)
check('all inside the page', inBox)
check('none over another', apart)
check('none is a thumbnail on a page of up to six (5 units or more)', small >= 5, String(small))
check('the page is filled one way or the other', thin > 0.999, String(thin))
check('six squares: the smallest is never under a quarter of the page high', Array.from({length: 200}, (_, s) => Math.min(...mixFit(sets.squares(6), W, H, GAP, s + 1).map((x) => x.h))).every((h) => h >= H / 4))
const key = (q) => q.map((x) => [x.x, x.y, x.w, x.h].map((v) => v.toFixed(1)).join()).join('|')
for (const n of [3, 4, 5, 6]) check(`${n} pictures sit in many ways`, new Set(Array.from({length: 40}, (_, s) => key(mixFit(sets.squares(n), W, H, GAP, s + 1)))).size >= 5)
check('one seed, one way', key(mixFit(sets.mixed(6), W, H, GAP, 9)) === key(mixFit(sets.mixed(6), W, H, GAP, 9)))
check('a shape that is missing or broken counts as square', mixFit([{ratio: NaN}, {ratio: 0}], W, H, GAP, 2).every((x) => near(x.w, x.h)))
check('a panorama and a tall strip still fit', mixFit([{ratio: 8}, {ratio: 0.15}], W, H, GAP, 2).every((x) => x.w > 0 && x.h > 0))
check('no room, nothing', mixFit(sets.squares(2), 0, 5, 1, 1).length === 0)
const cropped = Array.from({length: 40}, (_, s) => mixFit(sets.mixed(6).map((t) => ({...t, crop: true})), W, H, GAP, s + 1))
check('asked to crop: the pictures fill the whole page', cropped.every((q) => near(Math.min(...q.map((x) => x.x)), 0) && near(Math.min(...q.map((x) => x.y)), 0) && near(Math.max(...q.map((x) => x.x + x.w)), W) && near(Math.max(...q.map((x) => x.y + x.h)), H)))
check('and still none over another', cropped.every((q) => q.every((a, i) => q.every((b, j) => j <= i || a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6))))
const grounds = Array.from({length: 200}, (_, s) => mixGround(s + 1))
check('most pages are white, some ink, some navy', grounds.filter((g) => !g).length > 110 && grounds.includes('ink') && grounds.includes('navy'))
done()
