/*
  THE ONE TEST COMMAND. Every scripts/test-*.mjs is found by name, so a new test
  is run without being listed anywhere.

    npm test                     everything that runs on this machine
    npm test -- quick            no browser (seconds, side by side)
    npm test -- rooms            one area: rooms, pages, layout (more than one adds up)
    npm test -- quick rooms      one area, no browser
    npm test -- store            any test with "store" in its name
    npm test -- live             the browser tests of the deployed preview site (SITE_URL to point elsewhere)
    npm test -- --list           say what would run

  Kinds are read off each file: "browser" imports Playwright; "build" reads dist/
  (run npm run build first); "live" defaults to the preview site; the rest are
  "quick". Only live tests are left out unless asked for.

  EVERY test runs with the blank pictures on (scripts/lib/test-images-off.mjs),
  and REAL_IMAGES is taken out: a test never downloads the site's pictures. No
  browser test runs before the guard's own test has passed.
*/
import {spawn} from 'node:child_process'
import {existsSync, readdirSync, readFileSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import path from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const GUARD_TEST = 'test-test-images-off.mjs'
const AREAS = {
  rooms: /^test-(rooms-|goldens)/,
  pages: /^test-(pages-|page-body|page-addresses|builder-|blocks|pieces-|site-tool|row-|parts)/,
  layout: /^test-(layout-|goldens|post-|mosaic|gather-block|gather-rows|reading-layout)/,
}
const KINDS = ['quick', 'browser', 'build', 'live']

function kindOf(source) {
  const browser = /(from |require\(|import\(|\)\()['"]playwright['"]/.test(source)
  if (browser && /\?\? '(https:\/\/preview\.|http:\/\/localhost)/.test(source)) return 'live'
  if (/process\.argv\[2\] \?\? 'dist'/.test(source)) return 'build'
  return browser ? 'browser' : 'quick'
}

const args = process.argv.slice(2)
const words = args.filter((a) => !a.startsWith('--'))
const kinds = words.filter((w) => KINDS.includes(w))
const names = words.filter((w) => !KINDS.includes(w))

const tests = readdirSync(path.join(root, 'scripts'))
  .filter((f) => /^test-.*\.mjs$/.test(f))
  .sort()
  .map((file) => {
    const source = readFileSync(path.join(root, 'scripts', file), 'utf8')
    // The Rooms demo page, opened through scripts/lib/rooms-demo.mjs or by name, is built first.
    return {file, kind: kindOf(source), timed: source.includes('performance.now('), demo: /rooms-demo(\.html|\.mjs['"])/.test(source)}
  })
  .filter((t) => !names.length || names.some((n) => (AREAS[n] ? AREAS[n].test(t.file) : t.file.includes(n))))
  .filter((t) => (kinds.length ? kinds.includes(t.kind) : t.kind !== 'live' || names.includes(t.file)))

if (!tests.length) {
  console.error(`No test matches: ${words.join(' ')}`)
  process.exit(1)
}
if (args.includes('--list')) {
  for (const t of tests) console.log(`${t.kind.padEnd(8)}${t.file}`)
  console.log(`${tests.length} tests`)
  process.exit(0)
}

const env = {
  ...process.env,
  NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import=${pathToFileURL(path.join(root, 'scripts/lib/test-images-off.mjs')).href}`.trim(),
}
delete env.REAL_IMAGES

/** Runs one script; resolves with whether it passed and what it said. */
function run(file, extra = []) {
  const started = Date.now()
  return new Promise((resolve) => {
    // Its own process group, so a test that hangs takes its servers and browsers with it.
    const child = spawn(process.execPath, [path.join('scripts', file), ...extra], {cwd: root, env, detached: true})
    let out = ''
    const hear = (d) => (out += d)
    child.stdout.on('data', hear)
    child.stderr.on('data', hear)
    const timer = setTimeout(() => {
      out += '\nstopped: more than 10 minutes\n'
      process.kill(-child.pid, 'SIGKILL')
    }, 600_000)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({file, ok: code === 0, out, seconds: Math.round((Date.now() - started) / 1000)})
    })
  })
}

const results = []
function report(r) {
  results.push(r)
  console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.file} (${r.seconds}s)`)
  if (!r.ok) console.log(r.out.trimEnd().split('\n').slice(-40).map((l) => `      ${l}`).join('\n'))
}

const extraFor = (t) => (t.kind === 'live' && process.env.SITE_URL ? [process.env.SITE_URL] : [])
const skipped = []

// Quick ones side by side, except those that time themselves: crowded, they read as slow, so they follow one at a time.
const queue = tests.filter((t) => t.kind === 'quick' && !t.timed)
await Promise.all(
  Array.from({length: availableParallelism()}, async () => {
    for (let t; (t = queue.shift()); ) report(await run(t.file))
  }),
)
for (const t of tests.filter((t) => t.kind === 'quick' && t.timed)) report(await run(t.file))

// The rest one at a time: browsers are heavy, and some build into the same folders.
let rest = tests.filter((t) => t.kind !== 'quick')
if (!existsSync(path.join(root, 'dist'))) {
  skipped.push(...rest.filter((t) => t.kind === 'build').map((t) => `${t.file}: no dist/ (run npm run build)`))
  rest = rest.filter((t) => t.kind !== 'build')
}
if (rest.some((t) => t.kind !== 'build')) {
  const guard = await run(GUARD_TEST)
  report(guard)
  if (!guard.ok) {
    skipped.push(...rest.filter((t) => t.kind !== 'build' && t.file !== GUARD_TEST).map((t) => `${t.file}: the blank pictures are not working`))
    rest = rest.filter((t) => t.kind === 'build')
  } else rest = rest.filter((t) => t.file !== GUARD_TEST)
}
let demo
for (const t of rest) {
  if (t.demo) {
    // Once a run: every test that opens it reads the same build.
    demo ??= await run('build-rooms-demo.mjs')
    if (!demo.ok) {
      report({...demo, file: t.file})
      continue
    }
  }
  report(await run(t.file, extraFor(t)))
}

const failed = results.filter((r) => !r.ok)
if (skipped.length) console.log(`\nnot run:\n${skipped.map((s) => `  ${s}`).join('\n')}`)
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed, ${skipped.length} not run`)
if (failed.length) console.log(failed.map((r) => `  ${r.file}`).join('\n'))
// Not running a test that was asked for is a failure too.
process.exit(failed.length || skipped.length ? 1 : 0)
