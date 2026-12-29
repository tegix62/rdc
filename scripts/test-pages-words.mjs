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
/* posts: headings, lists, and a box of words among the rest of the body */
const post = [p('h', [sp('Head')], {style: 'h2'}), p('q', [sp('Words')]), p('l', [sp('Item')], {listItem: 'bullet', level: 1})]
{ const h = W.toHtml(post); check('headings and lists say so in the page', /data-para="h" data-h=""/.test(h) && /data-para="l" data-list=""/.test(h) && !/data-para="q" data/.test(h)) }
{ const r = W.fromTyped(post, [{key: 'h', runs: [{text: 'Head', marks: []}], head: true}, {key: 'h', runs: [{text: 'after', marks: []}], head: false}], key); check('Enter after a heading begins a plain paragraph', r[0] === post[0] && r[1].style === 'normal' && r[1]._key !== 'h') }
{ const r = W.fromTyped(post, [{key: 'l', runs: [{text: 'Item', marks: []}], list: true}, {key: 'l', runs: [{text: 'two', marks: []}], list: true}, {key: 'l', runs: [{text: 'out', marks: []}], list: false}], key); check('Enter in a list goes on with it; an empty line ends it', r[1].listItem === 'bullet' && !('listItem' in r[2]) && !('level' in r[2])) }
{ const r = W.fromTyped(post, [{key: 'q', runs: [{text: 'Words', marks: []}]}], key); check('the first paragraph rubbed out: what is first keeps its key, by which a layout holds the box', r.length === 1 && r[0]._key === 'h' && r[0].children[0].text === 'Words') }
{ const list = [post[0], {_type: 'image', _key: 'i'}, post[1], {_type: 'block', _key: 'blank', children: []}, post[2]], fresh = {...post[1], _key: 'new'}
  const r = W.putWords(list, post, [post[0], post[1], fresh, post[2]]).map((b) => b._key).join()
  check('words typed anew go back among the pictures and blanks where they were', r === 'h,i,q,new,blank,l' && W.putWords(list, post, [post[0]]).map((b) => b._key).join() === 'h,i,blank', r) }
/* two sizes of heading, lists and quotes */
const rich = [p('h3', [sp('Small')], {style: 'h3'}), p('n', [sp('Words')]), p('q', [sp('Said')], {style: 'blockquote'}), p('o', [sp('One')], {listItem: 'number', level: 1})]
{ const h = W.toHtml(rich); check('a small heading, a quote and a number say so in the page', /data-para="h3" data-h="3"/.test(h) && /data-para="q" data-q=""/.test(h) && /data-para="o" data-list="number"/.test(h), h) }
const as = (b, more) => ({key: b._key, runs: W.runsOf(b), head: false, quote: false, list: false, ...more})
const same = () => [as(rich[0], {head: 'h3'}), as(rich[1]), as(rich[2], {quote: true}), as(rich[3], {list: 'number'})]
check('untouched h3, quote and number come back the very same', W.fromTyped(rich, same(), key) === rich)
{ const t = same(); t[0].runs = [{text: 'Small changed', marks: []}]; check('an h3 stays h3 when its words are typed in', W.fromTyped(rich, t, key)[0].style === 'h3') }
{ const t = same(); t[0].head = 'h2'; t[1] = as(rich[1], {head: 'h3'}); t[2] = as(rich[2]); t[3] = as(rich[3], {list: 'bullet'}); const r = W.fromTyped(rich, t, key); check('each style can be changed to another', r[0].style === 'h2' && r[1].style === 'h3' && r[2].style === 'normal' && r[3].listItem === 'bullet' && r[3].level === 1, JSON.stringify(r)) }
{ const t = same(); t[1] = as(rich[1], {list: 'number'}); t[2] = as(rich[2], {list: 'bullet'}); t[3] = as(rich[3], {quote: true}); const r = W.fromTyped(rich, t, key); check('words become a list, a quote a list, a list a quote', r[1].listItem === 'number' && r[1].level === 1 && r[2].listItem === 'bullet' && r[2].style === 'normal' && r[3].style === 'blockquote' && !('listItem' in r[3]) && !('level' in r[3]), JSON.stringify(r)) }
/* underline, strike and code are never added here, but never lost either */
const marked = [p('u', [sp('a', ['underline']), sp('b', ['strike-through']), sp('c', ['code'])])]
{ const h = W.toHtml(marked); check('underline, strike and code are drawn as themselves, not as links', h.includes('<u>a</u>') && h.includes('<s>b</s>') && h.includes('<code>c</code>') && !h.includes('data-link'), h) }
{ const t = [as(marked[0])]; t[0].runs = [...t[0].runs, {text: ' more', marks: []}]; const r = W.fromTyped(marked, t, key); check('and are kept when the words are typed in', r[0].children.map((c) => c.marks.join()).join('|') === 'underline|strike-through|code|', JSON.stringify(r)) }
/* h4 is older text in a row beside a picture: the buttons do not write it, and typing in it must keep it */
{ const old = [p('s', [sp('Old')], {style: 'h4'})], t = [{key: 's', runs: [{text: 'Old words', marks: []}], head: 'h4', quote: false, list: false}]; check('an h4 stays h4 when its words are typed in', W.toHtml(old).includes('data-h="4"') && W.fromTyped(old, t, key)[0].style === 'h4') }
/* what is pasted */
const {JSDOM} = await import('jsdom')
const paste = (html) => W.fromPasted(new new JSDOM('').window.DOMParser().parseFromString(html, 'text/html').body)
const tell = (ps) => ps.map((x) => `${x.head || (x.quote ? 'quote' : x.list || 'p')}:${x.runs.map((r) => r.text + (r.marks.length ? `[${r.marks.map((m) => x.links?.[m] ?? m)}]` : '')).join('')}`).join(' / ')
const eq = (name, html, want) => { const got = tell(paste(html)); check(name, got === want, `${got}  want  ${want}`) }
eq('paste: headings, lists, quotes', '<h1>A</h1><h2>B</h2><h4>C</h4><p>D</p><ul><li>E</li></ul><ol><li><p>F</p></li></ol><blockquote><p>G</p></blockquote>', 'h2:A / h2:B / h3:C / p:D / bullet:E / number:F / quote:G')
eq('paste: bold, italic, links', '<p>a <strong>b</strong> <em>c</em> <a href="https://x.com/y">d</a> <a href="/about">e</a> <a href="mailto:a@b.co">f</a></p>', 'p:a b[strong] c[em] d[https://x.com/y] e[/about] f[mailto:a@b.co]')
eq('paste: unsafe links are only words', '<p><a href="javascript:alert(1)">a</a> <a href="data:text/html,x">b</a> <a href="//evil.com">c</a> <a href=" JavaScript:x">d</a> <a href="/\\evil.com">e</a></p>', 'p:a b c d e')
eq('paste: scripts, styles, pictures and handlers are dropped', '<style>p{}</style><script>bad()</script><p onclick="x()">ok<img src=x onerror=bad()><iframe>no</iframe></p>', 'p:ok')
eq('paste: Google Docs wraps all in a b that is not bold', '<b style="font-weight:normal"><p><span style="font-weight:400">a </span><span style="font-weight:700">b</span><span style="font-style:italic">c</span></p><h2><span style="font-weight:700">D</span></h2></b>', 'p:a b[strong]c[em] / h2:D')
eq('paste: underline, strike and code are not brought in', '<p><u>a</u> <s>b</s> <code>c</code></p>', 'p:a b c')
eq('paste: line breaks and source spacing', '<div>one\n   two<br>three<br></div>\n<div><br></div>', 'p:one two / p:three')
eq('paste: inline only', 'just <i>this</i>', 'p:just this[em]')
eq('paste: Word lists', '<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">·<span>   </span></span>A</p><p style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">1.<span> </span></span>B</p>', 'bullet:A / number:B')
eq('paste: nothing there', '<meta charset="utf-8"><p> </p>', '')
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0)
