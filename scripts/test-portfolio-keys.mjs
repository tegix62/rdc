/*
  The portfolio's keyboard (src/scripts/portfolio/keys.ts), in a real browser on
  a few made-up tiles: the arrows move a highlight only while the tiles are
  showing and no modifier is held, and Enter does what a click on the tile does.
*/
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import {buildTo} from './lib/bundle.mjs'
import {checker} from './lib/check.mjs'

const {check, done} = checker()
const bundle = await buildTo('portfolio-keys', 'keys.js', {entryPoints: ['src/scripts/portfolio/keys.ts'], platform: 'browser', format: 'iife', globalName: 'keys'})

const tile = (id, inner, cls = '') => `<div class="pf-item ${cls}" id="${id}" style="height:80px">${inner}<span class="pf-item__img">picture</span></div>`
const html = `<!doctype html><body style="height:4000px">
<div id="grid">
  ${tile('credit', '<a href="#collaborator">A collaborator</a>')}
  ${tile('bar', '<a class="pf-item__jump" href="#project">View project</a>')}
  ${tile('end', '<a href="#more">See more</a>', 'pf-end')}
</div>
<button id="other">A button</button>
<script>
  window.opened = []
  document.getElementById('grid').addEventListener('click', (e) => { if (!e.target.closest('a')) opened.push(e.target.closest('.pf-item').id) })
</script></body>`

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 800, height: 600}})
await page.setContent(html)
await page.addScriptTag({content: readFileSync(bundle, 'utf8')})
await page.evaluate(() => keys.startKeys(document.getElementById('grid'), () => 1))

/** Press it on the page body and say whether the page's handler took it. */
const taken = (key, mods = {}, on = 'body') => page.evaluate(([key, mods, on]) => {
  const e = new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true, ...mods})
  document.querySelector(on).dispatchEvent(e)
  return e.defaultPrevented
}, [key, mods, on])
const focused = () => page.evaluate(() => document.querySelector('.pf-item--focus')?.id ?? null)
const state = () => page.evaluate(() => ({opened: opened.splice(0).join(), hash: location.hash}))

check('tiles showing: an arrow moves the highlight', (await taken('ArrowRight')) && (await focused()) === 'credit')
for (const mod of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'])
  check(`with ${mod} held, an arrow is the browser's`, !(await taken('ArrowLeft', {[mod]: true})))

await taken('Enter')
let s = await state()
check('Enter on a tile with a credit link opens the tile, not the link', s.opened === 'credit' && s.hash === '', JSON.stringify(s))
await taken('ArrowRight')
await taken('Enter')
s = await state()
check('Enter on a tile with a project bar opens the tile too', s.opened === 'bar' && s.hash === '', JSON.stringify(s))
await taken('ArrowRight')
await taken('Enter')
s = await state()
check('Enter on the end tile, which is a button, follows its link', s.hash === '#more', JSON.stringify(s))
check('Enter on a button elsewhere on the page is that button\'s', !(await taken('Enter', {}, '#other')))

await page.evaluate(() => (document.getElementById('grid').style.display = 'none'))
for (const key of ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'])
  check(`tiles not showing: ${key} is left to scroll the page`, !(await taken(key)))
check('tiles not showing: Enter is left alone', !(await taken('Enter')))

await browser.close()
done()
