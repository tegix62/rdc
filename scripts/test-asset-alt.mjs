/*
  Which alt text a picture gets (lib/assetText.ts): the place's own words, else the words written on the picture itself.
  A post laid out in boxes (LayoutPost.astro) left out the second (31 Dec).
  Usage: node scripts/test-asset-alt.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile} from 'node:fs/promises'
import {buildTo} from './lib/bundle.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const sanity = {name: 'sanity-stub', setup(b) {
  b.onResolve({filter: /^\.\/sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
  b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: `export const sanityClient = {fetch: async () => [{_id: 'image-a-8x8-jpg', altText: 'A red door'}]}`, loader: 'js'}))
}}
const {altOf} = await import(await buildTo('asset-alt', 'alt.mjs', {entryPoints: [path.join(root, 'src/lib/assetText.ts')], plugins: [sanity]}))
const pic = (id, alt) => ({_type: 'image', ...(alt ? {alt} : {}), asset: {_ref: id}})
check("the picture's own words are used", (await altOf(pic('image-a-8x8-jpg'))) === 'A red door')
check("the place's words win", (await altOf(pic('image-a-8x8-jpg', 'Front door'))) === 'Front door')
check('neither: the fallback, else nothing', (await altOf(pic('image-b-8x8-jpg'), 'Title')) === 'Title' && (await altOf(pic('image-b-8x8-jpg'))) === '')
/* the laid-out post asks the same way for every picture, a set's too */
const post = await readFile(path.join(root, 'src/components/LayoutPost.astro'), 'utf8')
check('the laid-out post asks altOf, not the place alone', /await altOf\(/.test(post) && !/item\.alt/.test(post))
done()
