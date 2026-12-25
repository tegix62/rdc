/* The header's and footer's links (src/lib/siteLinks.ts): today's until changed in Studio, never a broken one. */
import {build} from 'esbuild'
const out = await build({entryPoints: [new URL('../src/lib/siteLinks.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'node'})
const {linksOf, isHere, headerButton, footerButton, HEADER_LINKS, FOOTER_LINKS} = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'))
let failed = 0
const check = (name, ok, more = '') => { console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}${ok || !more ? '' : ` - ${more}`}`); if (!ok) failed++ }
const say = (l) => l.map((x) => `${x.label}:${x.href}`).join()

check('nothing set: the header as it was', say(linksOf(null, 'headerLinks')) === 'Portfolio:/portfolio?view=all,About:/about,Video:/video', say(linksOf(null, 'headerLinks')))
check('nothing set: the footer as it was', say(linksOf({}, 'footerLinks', 'https://tally.so/r/x')) === 'Portfolio:/portfolio,Merch:/merchfolio,Collage:/collage,Video:/video,Blog:/blog,About:/about,Contact:https://tally.so/r/x')
check('Contact stays here when no form elsewhere is set', linksOf({}, 'footerLinks').at(-1).href === '/contact')
check('an emptied list is empty, not today\'s again', linksOf({headerLinks: []}, 'headerLinks').length === 0)
const set = {headerLinks: [{label: 'Blog', link: '/blog'}, {label: 'Shop', link: 'shop.example.com'}, {label: ' ', link: '/about'}, {label: 'No', link: 'javascript:alert(1)'}, {label: 'Empty'}, null]}
check('its own list, in its order; one with no words or no real link is left out', say(linksOf(set, 'headerLinks')) === 'Blog:/blog,Shop:https://shop.example.com', say(linksOf(set, 'headerLinks')))
check('one list does not touch the other', linksOf(set, 'footerLinks').length === FOOTER_LINKS.length)
check('the buttons keep their words until changed', headerButton({}) === 'Contact' && footerButton({footerButton: '  '}) === 'Get in Touch' && headerButton({headerButton: 'Write'}) === 'Write')
check('the page looked at is marked, whatever view or slash', isHere('/portfolio?view=all', '/portfolio/') && isHere('/portfolio?view=all', '/portfolio/up-close') && isHere('/about', '/about/') && !isHere('/about', '/') && !isHere('https://x.com/about', '/about'))
check('every link has a key of its own', new Set(HEADER_LINKS.map((l) => l._key)).size === HEADER_LINKS.length && new Set(FOOTER_LINKS.map((l) => l._key)).size === FOOTER_LINKS.length)
console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
