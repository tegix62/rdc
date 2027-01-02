/*
  What a case study brings into a deck (studio/tools/rooms/casePictures.ts).
  Usage: node scripts/test-rooms-case-pictures.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {casePages, casePictures, plainWords} from '../studio/tools/rooms/casePictures.ts'
const {check, done} = checker()
const pic = (n) => ({_type: 'image', asset: {_ref: `image-${n}-1x1-png`}})
const got = casePictures({main: 'image-a-1x1-png', sections: [
  {_type: 'mediaRowSection', items: [pic('b'), pic('a'), {_type: 'mediaVideo', poster: pic('v')}, {_type: 'mediaImage', asset: {_ref: 'file-x-mp4'}}]},
  {_type: 'textSection', text: []},
  {_type: 'mediaRowSection', items: [pic('c')]},
]})
check('the main picture, then the sections in order, each once, no video', got.join() === ['a', 'b', 'c'].map((n) => `image-${n}-1x1-png`).join(), got.join())
check('a case study with nothing has no pictures', casePictures({}).length === 0)
check('rich text becomes paragraphs', plainWords([{children: [{text: 'One '}, {text: 'two'}]}, {children: [{text: ''}]}, {children: [{text: 'Three'}]}]) === 'One two\n\nThree')
check('plain text stays', plainWords(' Hello ') === 'Hello' && plainWords(undefined) === '')
const boxes = (n) => casePages('t', 'm', n).map((p) => `${p.after}: ${p.boxes.map((b) => `${b.block}${b.part ? b.part.join('-') : ''}@${b.x}+${b.w}`).join(' ')}`).join(' | ')
check('the words stand beside the first three, the rest share a page', boxes(6) === 't: t@0+18 m0-3@20+38 | m: m3-6@0+58', boxes(6))
check('three or fewer need no second page', boxes(2) === 't: t@0+18 m0-2@20+38', boxes(2))
check('more than a page of the rest is left to the dealer', boxes(10) === 't: t@0+18 m0-3@20+38', boxes(10))
done()
