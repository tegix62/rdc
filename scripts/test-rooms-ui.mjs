/*
  The phone shell's shared tokens, button states and copy file (spec 2026-12-16 rooms UX,
  section 3; plan 2026-12-16-rooms-phone-shell-slice-1, task 1).
  Usage: node --experimental-strip-types scripts/test-rooms-ui.mjs
*/
import {COLOR, FONT} from '../studio/tools/look.ts'
import {buttonStyle, SELECTED, FAINT, FINGER} from '../studio/tools/buttonStyle.ts'
import {COPY} from '../studio/tools/rooms/ui/copy.ts'
import {moveBlock} from '../studio/tools/rooms/blocksUi.ts'
import {groupRooms} from '../studio/tools/rooms/homeGroups.ts'
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()

const VARIANTS = ['primary', 'quiet']
const STATES = ['rest', 'pressed', 'disabled', 'busy', 'confirm']

check('the palette is exactly ink, navy, navy dark, light gray, white and alert',
  JSON.stringify(COLOR) === JSON.stringify({ink: '#1a1a1a', navy: '#002885', navyDark: '#001c5e', gray: '#f4f4f4', white: '#ffffff', alert: '#a31515'}))
check('two typefaces only, each with a system fallback',
  /^'Inter Tight'.*system-ui/.test(FONT.head) && /^'Gothic A1'.*system-ui/.test(FONT.body) && !/Sanity|Helvetica|Arial/.test(FONT.head + FONT.body))

let bad = ''
for (const v of VARIANTS) for (const s of STATES) {
  const st = buttonStyle(v, s)
  const json = JSON.stringify(st)
  if (/opacity|rgba/i.test(json)) bad = `${v}/${s} is transparent`
  if (st.borderRadius !== 0) bad = `${v}/${s} has rounded corners`
  if (st.all !== 'unset' || 'border' in st) bad = `${v}/${s} draws a box`
}
check('no button state uses transparency or draws a box, and every corner is square', bad === '', bad)

check('primary rests navy and presses navy dark', buttonStyle('primary', 'rest').background === COLOR.navy && buttonStyle('primary', 'pressed').background === COLOR.navyDark)
check('quiet is navy words on nothing, light gray while pressed', buttonStyle('quiet', 'rest').background === 'none' && buttonStyle('quiet', 'rest').color === COLOR.navy && buttonStyle('quiet', 'pressed').background === COLOR.gray)
check('the second tap of a removal is solid alert', VARIANTS.every((v) => buttonStyle(v, 'confirm').background === COLOR.alert && buttonStyle(v, 'confirm').color === COLOR.white))
check('what does nothing now is light navy words with no fill', VARIANTS.every((v) => buttonStyle(v, 'disabled').color === FAINT && buttonStyle(v, 'disabled').background === 'none' && buttonStyle(v, 'disabled').cursor === 'default'))
check('every button is a finger tall', VARIANTS.every((v) => buttonStyle(v, 'rest').height === FINGER) && FINGER === 44)
check('a busy button keeps its label colour readable (white on navy for primary)', buttonStyle('primary', 'busy').color === COLOR.white)
check('what is chosen is a navy line under it and bold, with no box and no fill', SELECTED.boxShadow === `inset 0 -3px 0 ${COLOR.navy}` && SELECTED.fontWeight === 700 && !('background' in SELECTED) && !('border' in SELECTED))
check('and Safari draws it: all: unset turns -webkit-box-shadow off there, over box-shadow', SELECTED.WebkitBoxShadow === SELECTED.boxShadow)

const strings = []
const walk = (o, path = 'COPY') => { for (const [k, v] of Object.entries(o)) typeof v === 'string' ? strings.push([`${path}.${k}`, v]) : walk(v, `${path}.${k}`) }
walk(COPY)
check('the copy file has strings for home, room, blocks, bar and common', ['home', 'room', 'blocks', 'bar', 'common'].every((k) => COPY[k] && Object.keys(COPY[k]).length))
const dotty = strings.filter(([, s]) => /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./.test(s))
check('no copy string holds a dot, ellipsis, bullet, arrow or check glyph', dotty.length === 0, dotty.map(([k]) => k).join(', '))
check('the wording Chris sees on phone is kept', COPY.blocks.startsNewPage === 'Starts a new page' && COPY.bar.send === 'Send to client' && COPY.bar.sendChanges === 'Send changes' && COPY.home.newRoom === 'New room')

// moveBlock: the list's reorder rule, shared by the desktop list and the phone list
const B = (id) => ({id, type: id === 'cover' ? 'cover' : 'words'})
const list = [B('cover'), B('a'), B('b'), B('c')]
const ids = (l) => l.map((b) => b.id).join(',')
check('moveBlock puts a block at the place of the row it is moved to', ids(moveBlock(list, 'a', 2)) === 'cover,b,a,c')
check('moveBlock never moves the cover, nor anything above it', moveBlock(list, 'cover', 2) === list && ids(moveBlock(list, 'b', 0)) === 'cover,b,a,c')
check('moveBlock returns the same array when nothing changes', moveBlock(list, 'a', 1) === list && moveBlock(list, 'zzz', 2) === list)

// groupRooms: the phone Home's groups
const R = (id, company, status) => ({id, company, status})
const gs = groupRooms([R(1, 'A', 'closed'), R(2, 'B', 'active'), R(3, 'B', 'active'), R(4, 'C', 'pitch')])
check('groupRooms orders the groups Client rooms, Pitches, Closed', gs.map((g) => g.title).join(',') === 'Client rooms,Pitches,Closed')
check('groupRooms keeps the input order inside a group, and two rooms with one name stay two rooms', gs[0].rooms.map((r) => r.id).join(',') === '2,3')
check('groupRooms leaves an empty group out', groupRooms([R(1, 'x', 'closed')]).length === 1 && groupRooms([]).length === 0)
check('groupRooms puts a room of an unknown status under Client rooms, so it never disappears', groupRooms([R(9, 'odd', 'paused')])[0].title === 'Client rooms')
check('a deck has its own group, above the client rooms', groupRooms([R(1, 'a', 'active'), {...R(2, 'b', 'active'), deck: 1}]).map((g) => g.title).join() === 'Decks,Client rooms')
done()
