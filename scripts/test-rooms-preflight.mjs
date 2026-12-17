/*
  Upload pre-flight helpers (plan 2026-12-17-rooms-upload-screens-slice-6, task 1).
  Usage: node --experimental-strip-types scripts/test-rooms-preflight.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {preflight, sizeText, rangeText} from '../studio/tools/rooms/preflight.ts'
const {check, done} = checker()
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./
const big = (name, size, type = 'image/jpeg') => { const f = new File(['x'], name, {type}); Object.defineProperty(f, 'size', {value: size}); return f }
const MB = 1024 * 1024

const twelve = Array.from({length: 12}, (_, i) => big(`IMG_${i}.jpg`, 4 * MB))
const p = preflight(twelve, [], {onlyImages: true})
check('12 photos of 4 MB: count 12, size 48 MB', p.count === 12 && sizeText(p.bytes) === '48 MB', `${p.count} ${sizeText(p.bytes)}`)
const pdf = preflight([...twelve.slice(0, 2), big('notes.pdf', 10, 'application/pdf')], [], {onlyImages: true})
check('a PDF is skipped by name, not accepted', pdf.skipped.join() === 'notes.pdf' && pdf.accepted.length === 2 && pdf.count === 2)
const rep = preflight([big('IMG_1.jpg', 100), big('IMG_2.jpg', 100), big('IMG_3.jpg', 100)], [{name: 'IMG_1.jpg', size: 100}, {name: 'IMG_2.jpg', size: 999}], {onlyImages: true})
check('same name and size is a repeat; same name, other size is not', rep.repeats.length === 1 && rep.repeats[0].file.name === 'IMG_1.jpg' && rep.accepted.length === 3)
for (const [c, want] of [[{type: 'cellular'}, true], [{effectiveType: '3g'}, true], [{effectiveType: '2g'}, true], [{type: 'wifi'}, false], [{effectiveType: '4g'}, false], [undefined, false]]) {
  check(`connection ${JSON.stringify(c)} cellular is ${want}`, preflight(twelve.slice(0, 1), [], {onlyImages: true, connection: c}).cellular === want)
}
check('sizes read plainly', sizeText(900 * 1024) === '900 KB' && sizeText(1.2 * 1024 * MB) === '1.2 GB' && sizeText(0) === '0 KB')
check('ranges', rangeText([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]) === '6 to 17' && rangeText([6]) === '6' && rangeText([6, 9]) === '6 to 9' && rangeText([]) === '')
check('no dot-like character in the texts', !DOTS.test(sizeText(1.5 * MB) + rangeText([1, 2])))
done()
