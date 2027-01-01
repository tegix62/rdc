/*
  Full screen in a room (src/lib/rooms/deck/present.ts, renderPresent): which way a key, a swipe or a press goes, and
  one page drawn at a time with nothing of the room's menu on it.
*/
import {checker} from './lib/check.mjs'
import {composeRoom} from '../src/lib/rooms/deck/compose.ts'
import {renderPresent} from '../src/lib/rooms/deck/render.ts'
import {keyMove, moveTo, presentFormat, swipeMove} from '../src/lib/rooms/deck/present.ts'
import {deckCtx, QID} from './lib/deck-fixtures.mjs'
const {check, eq, done} = checker({detailOnOk: false})

eq('keys on', ['ArrowRight', 'ArrowDown', 'PageDown', ' '].map((key) => keyMove({key})), ['next', 'next', 'next', 'next'])
eq('keys back', ['ArrowLeft', 'ArrowUp', 'PageUp'].map((key) => keyMove({key})).concat(keyMove({key: ' ', shiftKey: true})), ['prev', 'prev', 'prev', 'prev'])
eq('first, last, out, and a key that is not ours', ['Home', 'End', 'Escape', 'a'].map((key) => keyMove({key})), ['first', 'last', 'close', null])
eq('never past either end', [moveTo(0, 4, 'prev'), moveTo(3, 4, 'next'), moveTo(1, 4, 'next'), moveTo(2, 4, 'first'), moveTo(0, 4, 'last')], [0, 3, 2, 0, 3])
eq('a swipe left or up goes on, right or down back, a tap neither', [swipeMove(-80, 5), swipeMove(3, -80), swipeMove(80, 0), swipeMove(0, 80), swipeMove(10, -12)], ['next', 'next', 'prev', 'prev', null])
eq('the page shape for the window', [presentFormat(1920, 1080), presentFormat(1440, 960), presentFormat(390, 844), presentFormat(820, 1180)], ['wide', 'standard', 'wide', 'standard'])

const ctx = {...deckCtx(), menu: true}
const pages = composeRoom(ctx.room, ctx.updates).filter((p) => p.update === 2)
const all = pages.map((_, i) => renderPresent(pages, i, ctx))
check('one page at a time', all.every((h) => h.split('<section').length === 2))
check('every page is reached', all.length === pages.length && all.every((h, i) => h.includes(`data-key="${pages[i].key}"`)))
check('the question can be answered there, once', all.filter((h) => h.includes(`data-answer="${QID}"`)).length === 1)
check('sketches can be enlarged there', all.some((h) => h.includes('data-tile=')))
check('no way back before the first page, nor on after the last', /data-present-go="prev"[^>]*disabled/.test(all[0]) && /data-present-go="next"[^>]*disabled/.test(all.at(-1)))
const turned = renderPresent(pages, 1, ctx, 1)
check('turning: the page it came from is under it, out of reach', turned.split('<section').length === 3 && /class="pp was"[^>]*inert/.test(turned) && turned.indexOf(`data-key="${pages[0].key}"`) < turned.indexOf(`data-key="${pages[1].key}"`))
check('a page that is not there draws nothing', renderPresent(pages, 99, ctx) === '')
done()
