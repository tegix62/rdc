/*
  The phone shell's shared tokens, button states and copy file (spec 2026-12-16 rooms UX,
  section 3; plan 2026-12-16-rooms-phone-shell-slice-1, task 1).
  Usage: node --experimental-strip-types scripts/test-rooms-ui.mjs
*/
import {COLOR, FONT} from '../studio/tools/rooms/ui/tokens.ts'
import {buttonStyle} from '../studio/tools/rooms/ui/states.ts'
import {COPY} from '../studio/tools/rooms/ui/copy.ts'
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()

const VARIANTS = ['primary', 'secondary', 'quiet']
const STATES = ['rest', 'pressed', 'focus', 'disabled', 'busy', 'done', 'confirm']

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
}
check('no button state uses transparency, and every corner is square', bad === '', bad)

check('primary rests navy and presses navy dark', buttonStyle('primary', 'rest').background === COLOR.navy && buttonStyle('primary', 'pressed').background === COLOR.navyDark)
check('secondary presses ink', buttonStyle('secondary', 'pressed').background === COLOR.ink)
check('secondary asks again in alert', buttonStyle('secondary', 'confirm').background === COLOR.alert)
check('disabled is a dashed ink outline on light gray (primary and secondary)',
  ['primary', 'secondary'].every((v) => buttonStyle(v, 'disabled').background === COLOR.gray && buttonStyle(v, 'disabled').border === `1px dashed ${COLOR.ink}`))
check('primary and secondary are 48px tall, quiet 40px', buttonStyle('primary', 'rest').height === 48 && buttonStyle('secondary', 'rest').height === 48 && buttonStyle('quiet', 'rest').height === 40)
check('a busy button keeps its label colour readable (white on navy for primary)', buttonStyle('primary', 'busy').color === COLOR.white)

const strings = []
const walk = (o, path = 'COPY') => { for (const [k, v] of Object.entries(o)) typeof v === 'string' ? strings.push([`${path}.${k}`, v]) : walk(v, `${path}.${k}`) }
walk(COPY)
check('the copy file has strings for home, room, blocks, bar and common', ['home', 'room', 'blocks', 'bar', 'common'].every((k) => COPY[k] && Object.keys(COPY[k]).length))
const dotty = strings.filter(([, s]) => /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./.test(s))
check('no copy string holds a dot, ellipsis, bullet, arrow or check glyph', dotty.length === 0, dotty.map(([k]) => k).join(', '))
check('the wording Chris sees on phone is kept', COPY.blocks.startsNewPage === 'Starts a new page' && COPY.bar.send === 'Send to client' && COPY.bar.sendChanges === 'Send changes' && COPY.home.newRoom === 'New room')
done()
