/*
  Embed blocks in a blog post: what a paste is allowed to become.
  See src/lib/embed.ts. Pure logic, run in the build check.

  The point of this file is the second half: nothing from a paste may reach
  the page except a src from an allowed host, and the values are escaped.

  Usage: node scripts/test-embed.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || !detail ? '' : ` - ${detail}`}`)
}

const outdir = path.join(root, 'node_modules', '.cache', 'embed-test')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'embed.mjs')
await build({
  entryPoints: [path.join(root, 'src/lib/embed.ts')],
  outfile, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'error',
})
const {parseEmbed, embedProblem, embedHtml} = await import(outfile)

// The code Chris actually pasted, verbatim.
const bandcamp = `<iframe style="border: 0; width: 100%; height: 42px;" src="https://bandcamp.com/EmbeddedPlayer/album=3930746620/size=small/bgcol=ffffff/linkcol=0687f5/track=3052322239/transparent=true/" seamless><a href="https://markkozelek.bandcamp.com/album/the-kids-live-in-london">The Kids - Live In London by Mark Kozelek</a></iframe>`

const e = parseEmbed(bandcamp)
check('the real Bandcamp paste is accepted', !!e)
check('its src is kept exactly', e?.src === 'https://bandcamp.com/EmbeddedPlayer/album=3930746620/size=small/bgcol=ffffff/linkcol=0687f5/track=3052322239/transparent=true/', e?.src)
check('its height comes from the style - 42px, the small player', e?.height === 42, String(e?.height))
check('its title comes from the fallback link', e?.title === 'The Kids - Live In London by Mark Kozelek', e?.title)
check('it is named as Bandcamp', e?.service === 'Bandcamp')

check('a bare player link works too', !!parseEmbed('https://bandcamp.com/EmbeddedPlayer/album=3930746620/size=small/'))
check('Spotify is allowed', !!parseEmbed('<iframe src="https://open.spotify.com/embed/track/abc" height="152"></iframe>'))
check('an attribute height is read', parseEmbed('<iframe src="https://open.spotify.com/embed/track/abc" height="352"></iframe>')?.height === 352)
check('no height falls back to a sensible one', parseEmbed('https://open.spotify.com/embed/track/abc')?.height === 152)
check('an absurd height is clamped', parseEmbed('<iframe src="https://open.spotify.com/embed/x" height="99999"></iframe>')?.height === 1000)

// --- what must NOT get through ---
check('a script is not an embed', parseEmbed('<script>alert(1)</script>') === null)
check('a host off the list renders nothing', parseEmbed('<iframe src="https://evil.example/x"></iframe>') === null)
check('and the field says which hosts are allowed', /Bandcamp/.test(embedProblem('<iframe src="https://evil.example/x"></iframe>') ?? ''))
check('plain http is refused', parseEmbed('<iframe src="http://bandcamp.com/EmbeddedPlayer/x"></iframe>') === null)
check('a javascript: src is refused', parseEmbed('<iframe src="javascript:alert(1)"></iframe>') === null)
check('YouTube is pointed at the Video block instead',
  parseEmbed('<iframe src="https://www.youtube.com/embed/abc"></iframe>') === null &&
  /Video block/.test(embedProblem('<iframe src="https://www.youtube.com/embed/abc"></iframe>') ?? ''))
check('a lookalike host is refused', parseEmbed('<iframe src="https://bandcamp.com.evil.example/x"></iframe>') === null)
check('empty and missing pastes are nothing', parseEmbed('') === null && parseEmbed(undefined) === null && parseEmbed(42) === null)

// --- the markup: nothing from the paste passes through raw ---
const sneaky = parseEmbed('<iframe src="https://bandcamp.com/EmbeddedPlayer/x" onload="alert(1)" title="a &quot;quoted&quot; <b>title</b>"></iframe>')
const html = sneaky ? embedHtml(sneaky) : ''
check('an onload= in the paste does not reach the page', !!sneaky && !/onload/i.test(html), html)
check('a title with quotes and tags is escaped', /title="a &quot;quoted&quot; &lt;b&gt;title&lt;\/b&gt;"/.test(html), html)
check('the iframe is lazy-loaded', /loading="lazy"/.test(embedHtml(e)))
check('the real paste renders as one iframe and nothing else',
  (embedHtml(e).match(/<iframe/g) ?? []).length === 1 && !/<a\b|seamless/.test(embedHtml(e)))

/* every address Studio shows a still for plays on the page */
{
  const out = path.join(outdir, 'video.mjs')
  await build({entryPoints: [path.join(root, 'src/lib/video.ts')], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error'})
  const {embedUrl, linkShape, videoShape, clipShapes} = await import(out)
  const id = 'dQw4w9WgXcQ'
  const missed = [`https://www.youtube.com/watch?v=${id}`, `https://www.youtube.com/watch?v=${id}?si=x`, `https://m.youtube.com/watch?v=${id}`, `https://youtu.be/${id}?si=xyz`, `https://www.youtube.com/shorts/${id}?feature=share`, `https://www.youtube.com/live/${id}?feature=share`, `https://www.youtube.com/embed/${id}`, `https://www.youtube-nocookie.com/embed/${id}`, `youtube.com/watch?v=${id}`]
    .filter((u) => embedUrl(u) !== `https://www.youtube.com/embed/${id}`)
  check('every YouTube address plays, a Short too', missed.length === 0, missed.join(' | '))
  check('Vimeo plays; a channel, another site and no address do not', embedUrl('https://vimeo.com/76979871') === 'https://player.vimeo.com/video/76979871' && [`https://www.youtube.com/@chris`, 'https://example.com/x', '', null, {}, 'words'].every((u) => embedUrl(u) === null))
  check('a Short is upright, the rest 16:9', linkShape(`https://www.youtube.com/shorts/${id}`) < 1 && linkShape(`https://youtu.be/${id}`) > 1 && linkShape(undefined) > 1)
  const file = {videoSrc: 'https://video.example.com/a.mp4'}, poster = {videoPoster: {asset: {_ref: 'image-ab12-800x1000-jpg'}}}
  check('a video file is 16:9 until its shape is read, then its own', videoShape(file) === 16 / 9 && !!clipShapes.set(file.videoSrc, 9 / 16) && videoShape(file) === 9 / 16)
  check('a poster says the shape before the file does', videoShape({...file, ...poster}) === 0.8)
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll embed checks pass.')
process.exit(failures ? 1 : 0)
