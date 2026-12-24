/*
  No built page asks for a whole video before it is reached. Two Point Oh and Hug a Mug downloaded 49 MB and 35 MB of
  clips before anyone scrolled (December 2026): an autoplay attribute or preload="auto" fetches every clip at once.
  Video.astro marks them data-autoplay and starts each as it comes near.
  Usage: node scripts/test-loads-what-is-near.mjs [dist]   (after a build)
*/
import {readdirSync, readFileSync} from 'node:fs'
import path from 'node:path'

const dist = process.argv[2] ?? 'dist'
let clips = 0
const bad = []
for (const f of readdirSync(dist, {recursive: true}).filter((f) => f.endsWith('.html'))) {
  for (const [tag] of readFileSync(path.join(dist, f), 'utf8').matchAll(/<video\b[^>]*>/g)) {
    clips++
    if (/\sautoplay\b/.test(tag) || !/\spreload="(none|metadata)"/.test(tag)) bad.push(`${f}: ${tag.slice(0, 160)}`)
  }
}
for (const b of bad) console.log(`FAIL  ${b}`)
if (!clips) { console.log('FAIL  no video on any page: is this a built site?'); process.exit(1) }
console.log(bad.length ? `${bad.length} of ${clips} clips download before they are reached` : `ok    ${clips} clips, none downloads before it is reached`)
process.exit(bad.length ? 1 : 0)
