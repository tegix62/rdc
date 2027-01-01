/*
  G2, NOTHING LEFT BEHIND: fails on a file or an export that nothing uses (knip), and on new copy-paste (jscpd: six lines
  or more, the same). The few there are today are listed in scripts/limits.json, and the list can only get shorter.
  Usage: node scripts/test-nothing-left.mjs
*/
import {spawnSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {checker} from './lib/check.mjs'
import {LIMITS, ratchet, root} from './lib/limits.mjs'

const check = checker()
const bin = (name) => path.join(root, 'node_modules/.bin', name)

const knip = spawnSync(bin('knip'), ['--include', 'files,exports', '--reporter', 'json', '--no-exit-code'], {cwd: root, encoding: 'utf8', maxBuffer: 64e6})
if (knip.status !== 0) {
  console.error(`knip did not run: ${knip.error?.message ?? knip.stderr}`)
  process.exit(1)
}
const unused = {}
for (const i of JSON.parse(knip.stdout).issues) {
  for (const f of i.files ?? []) unused[f.name] = 1
  for (const e of i.exports ?? []) unused[`${i.file} ${e.name}`] = 1
}
ratchet(check, 'code nothing uses', unused, Object.fromEntries(LIMITS.unused.map((n) => [n, 1])), 'remove it')

const out = mkdtempSync(path.join(os.tmpdir(), 'jscpd-'))
const copy = spawnSync(bin('jscpd'), ['src', 'studio', 'functions', 'scripts/lib', '--min-tokens', '60', '--min-lines', '6', '--format', 'typescript,tsx,javascript,css,markup',
  '--ignore', '**/node_modules/**,**/dist/**', '--reporters', 'json', '--output', out, '--silent'], {cwd: root, encoding: 'utf8'})
let clones
try {
  clones = JSON.parse(readFileSync(path.join(out, 'jscpd-report.json'), 'utf8')).duplicates
} catch {
  console.error(`jscpd did not run: ${copy.error?.message ?? copy.stderr}`)
  process.exit(1)
}
rmSync(out, {recursive: true, force: true})
// Counted by the pair of files, so that moving lines about says nothing.
const pairs = {}
const where = {}
for (const c of clones) {
  const name = (f) => path.relative(root, path.resolve(root, f.name)).replace(/:.*$/, '')
  const key = [name(c.firstFile), name(c.secondFile)].sort().join(' + ')
  pairs[key] = (pairs[key] ?? 0) + 1
  ;(where[key] ??= []).push(`${c.firstFile.start}-${c.firstFile.end} and ${c.secondFile.start}-${c.secondFile.end}`)
}
ratchet(check, 'copy-paste', pairs, LIMITS.copies, 'write it once')
for (const [k, n] of Object.entries(pairs)) if (n > (LIMITS.copies[k] ?? 0)) console.log(`      ${k}: lines ${where[k].join('; ')}`)
check.done()
