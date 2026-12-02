/*
  The stage 4 conversions (scripts/lib/stage4-convert.mjs): each retired
  page-builder block becomes a media row that keeps its pictures, videos,
  words and settings, and the hidden legacy fields are cleared. Offline.
  Usage: node scripts/test-stage4-convert.mjs
*/
import {convertBlock, convertDocument, LEGACY_FIELDS} from './lib/stage4-convert.mjs'

let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}${detail ? ` - ${detail}` : ''}`)
  else {
    failures += 1
    console.log(`FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}
const img = (id) => ({_type: 'image', asset: {_type: 'reference', _ref: id}, alt: 'a'})
const types = (row) => (row.items ?? []).map((i) => i._type).join(',')

const two = convertBlock({_type: 'twoUpSection', _key: 'k2', imageLeft: img('L'), imageRight: img('R'), label: 'Pair'})
check('two-up becomes a shape-sized row of two', two._type === 'mediaRowSection' && two._key === 'k2' && types(two) === 'mediaImage,mediaImage' && two.rowLayout === 'shape' && two.label === 'Pair')
check('two-up keeps left then right', two.items[0].image.asset._ref === 'L' && two.items[1].image.asset._ref === 'R')
const three = convertBlock({_type: 'threeUpSection', _key: 'k3', imageOne: img('1'), imageThree: img('3')})
check('three-up keeps the pictures it has, in order', types(three) === 'mediaImage,mediaImage' && three.items[1].image.asset._ref === '3')
const full = convertBlock({_type: 'fullImageSection', _key: 'kf', image: img('F'), plateFit: 'whole'})
check('full image becomes a row of one', types(full) === 'mediaImage' && full.items[0].image.asset._ref === 'F')
const vid = convertBlock({_type: 'videoSection', _key: 'kv', url: 'https://youtu.be/x', videoPlayback: 'click', videoMuted: true, caption: [{_type: 'block'}], videoPoster: img('P')})
check('video keeps link, playback, mute, caption and poster', types(vid) === 'mediaVideo' && vid.items[0].url === 'https://youtu.be/x' && vid.items[0].videoPlayback === 'click' && vid.items[0].videoMuted === true && vid.items[0].caption.length === 1 && vid.items[0].videoPoster.asset._ref === 'P')
const it = convertBlock({_type: 'imageTextSection', _key: 'ki', image: img('I'), imagePosition: 'Right', heading: 'The brief', text: 'Words.\n\nMore words.'})
check('image + text becomes an equal row of words and picture', it.rowLayout === 'fit' && types(it) === 'mediaTextItem,mediaImage', types(it))
check('its heading and paragraphs carry over', it.items[0].body[0].style === 'h3' && it.items[0].body[0].children[0].text === 'The brief' && it.items[0].body.length === 3)
check('picture on the left stays on the left', types(convertBlock({_type: 'imageTextSection', _key: 'x', image: img('I'), imagePosition: 'Left', text: 'a'})) === 'mediaImage,mediaTextItem')
check('every new item has a key', [two, three, full, vid, it].every((r) => r.items.every((i) => typeof i._key === 'string' && i._key.length > 0)))
check('other blocks pass through untouched', JSON.stringify(convertBlock({_type: 'mediaRowSection', _key: 'm', items: []})) === JSON.stringify({_type: 'mediaRowSection', _key: 'm', items: []}))
check('a block with no pictures left is dropped', convertBlock({_type: 'twoUpSection', _key: 'e'}) === null)

const doc = {_id: 'abc', _type: 'caseStudy', title: 'T', sections: [{_type: 'twoUpSection', _key: 'a', imageLeft: img('L')}, {_type: 'mediaRowSection', _key: 'b', items: []}], body: [{_type: 'block'}], servicesRendered: [{_type: 'block'}], merchGrid: [img('m')], filmEmbed: 'https://youtu.be/f', accentColor: '#333'}
const {draft, changes} = convertDocument(doc)
check('the result is a draft of the same document', draft._id === 'drafts.abc' && draft._type === 'caseStudy' && draft.title === 'T')
check('retired blocks converted, order kept', draft.sections.map((s) => s._type).join(',') === 'mediaRowSection,mediaRowSection' && draft.sections[0]._key === 'a')
check('legacy fields are left alone (hidden in Studio instead)', LEGACY_FIELDS.filter((f) => f in doc).every((f) => JSON.stringify(draft[f]) === JSON.stringify(doc[f])), LEGACY_FIELDS.join(', '))
check('film embed and accent colour kept', draft.filmEmbed === 'https://youtu.be/f' && draft.accentColor === '#333')
check('changes are listed for the report', changes.length === 1, changes.join(' | '))
check('system fields are not copied', !('_rev' in convertDocument({...doc, _rev: 'r', _updatedAt: 'x'}).draft))
check('the source document is not changed', doc.body && doc.sections[0]._type === 'twoUpSection')
check('a document with nothing to change gives no draft', convertDocument({_id: 'z', _type: 'page', sections: []}).draft === null)

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
