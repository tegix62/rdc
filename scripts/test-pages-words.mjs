/* PAGES: words typed on the page, as data (src/lib/builder/words.ts). node scripts/test-pages-words.mjs */
import {build} from 'esbuild'
const out = await build({entryPoints: ['src/lib/builder/words.ts'], bundle: true, format: 'esm', write: false})
const W = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
let bad = 0, n = 0
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok   ' : 'FAIL ', name, ok ? '' : more) }
const sp = (text, marks = [], k = `s${n++}`) => ({_type: 'span', _key: k, text, marks})
const p = (key, children, more = {}) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children, ...more})
const body = [p('a', [sp('One '), sp('bold', ['strong']), sp(' and a '), sp('link', ['l1']), sp('.')], {markDefs: [{_key: 'l1', _type: 'link', href: 'https://example.com'}]}), p('b', [sp('Two & <two>')], {listItem: 'bullet', level: 1})]
const typed = (b) => b.map((x) => ({key: x._key, runs: W.runsOf(x)}))
const key = () => `new${n++}`
check('nothing typed gives back the very same words', W.fromTyped(body, typed(body), key) === body)
const html = W.toHtml(body)
check('bold, links and odd letters go into the page as they should', html.includes('<b>bold</b>') && html.includes('data-link="l1"') && html.includes('Two &amp; &lt;two&gt;') && !html.includes('href'))
{ const t = typed(body); t[1].runs = [{text: 'Two changed', marks: []}]; const r = W.fromTyped(body, t, key); check('one paragraph changed leaves the other the same object, and stays in its list', r[0] === body[0] && r[1]._key === 'b' && r[1].children[0].text === 'Two changed' && r[1].listItem === 'bullet') }
{ const r = W.fromTyped(body, [{key: 'a', runs: [{text: 'One ', marks: []}]}, {key: 'a', runs: [{text: 'link', marks: ['l1']}]}, typed(body)[1]], key); check('Enter: two paragraphs with keys of their own, the link goes with its words', r.length === 3 && r[0]._key === 'a' && r[1]._key !== 'a' && r[0].markDefs.length === 0 && r[1].markDefs[0].href === 'https://example.com' && r[2] === body[1]) }
{ const r = W.fromTyped(body, [], key); check('everything rubbed out leaves one empty paragraph to type in', r.length === 1 && r[0]._key === 'a' && r[0].children.length === 1 && r[0].children[0].text === '') }
check('the browser\'s own spaces come back as plain ones', W.fromTyped(body, [{key: 'b', runs: [{text: 'a\u00a0b', marks: []}]}], key)[0].children[0].text === 'a b')
check('a mark that is no link of this text is dropped', W.fromTyped(body, [{key: 'b', runs: [{text: 'x', marks: ['zz', 'em']}]}], key)[0].children[0].marks.join() === 'em')
check('words with a picture among them are for the form', !W.canType([...body, {_type: 'image', _key: 'i'}]) && W.canType(body) && !W.canType([]))
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0)
