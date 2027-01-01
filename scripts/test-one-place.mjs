/*
  G1, ONE PLACE ONLY: each of these jobs has a file that does it (docs/ui-rules.md). A new place doing it fails here, naming
  that file. The places that already did are listed by number in scripts/limits.json, and the numbers can only go down.
  Covers the Studio (studio/), where the shared parts are; the public site has its own (E10).
  Usage: node scripts/test-one-place.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/check.mjs'
import {files, LIMITS, ratchet, read} from './lib/limits.mjs'

const {transformSync} = createRequire(import.meta.url)('esbuild')

const JOBS = [
  {
    id: 'field', what: 'a browser field (typing box, file chooser, tick box)',
    use: 'RoomsTextInput, RoomsTextArea, RoomsCheckbox, TypeWords, Pictures, WorkPicker', home: ['studio/tools/rooms/RoomsTextInput.tsx', 'studio/tools/rooms/RoomsTextArea.tsx', 'studio/tools/rooms/RoomsCheckbox.tsx', 'studio/tools/pages/TypeWords.tsx', 'studio/tools/WorkPicker.tsx'],
    find: /<input\b|<textarea\b|\bcontentEditable[={\s]/g,
  },
  {
    id: 'outside', what: 'closing on a press outside',
    use: 'studio/tools/pop.ts', home: ['studio/tools/pop.ts'],
    find: /addEventListener\(\s*['"](?:pointerdown|mousedown)['"]/g,
  },
  {
    id: 'button', what: 'a drawn button',
    use: 'RButton, IconButton, Group in studio/tools/button.tsx', home: ['studio/tools/button.tsx', 'studio/tools/WorkPicker.tsx'],
    find: /<button\b|createElement\(\s*['"]button['"]/g,
  },
  {
    id: 'color', what: 'a color',
    use: 'COLOR in studio/tools/look.ts', home: ['studio/tools/look.ts'],
    find: /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\brgba?\(/g,
  },
  {
    id: 'send', what: 'sending a file',
    use: 'sendFile in studio/tools/pages/Pictures.tsx, or studio/lib/uploadVideo.ts', home: ['studio/tools/pages/Pictures.tsx', 'studio/lib/uploadVideo.ts'],
    find: /assets\.upload\(|new XMLHttpRequest\b/g,
  },
]

// Without comments: they name these things all the time.
const code = files()
  .filter((f) => /^studio\/(?!migration\/).*\.tsx?$/.test(f) && !f.endsWith('.d.ts'))
  .map((f) => [f, transformSync(read(f), f.endsWith('x') ? {loader: 'tsx', jsx: 'preserve'} : {loader: 'ts'}).code])

const check = checker()
for (const job of JOBS) {
  const found = {}
  for (const [f, text] of code) {
    const n = job.home.includes(f) ? 0 : (text.match(job.find)?.length ?? 0)
    if (n) found[f] = n
  }
  ratchet(check, job.what, found, LIMITS.onePlace[job.id] ?? {}, `use ${job.use}`)
}
check.done()
