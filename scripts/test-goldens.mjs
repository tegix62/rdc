/*
  The shared layout foundation must not change what either engine draws:
  compares today's output with scripts/fixtures/goldens/*.json.
  Usage: node scripts/test-goldens.mjs
*/
import path from 'node:path'
import {readFile} from 'node:fs/promises'
import {checker} from './lib/fake-d1.mjs'
import {goldens, GOLDEN_DIR} from './record-goldens.mjs'
const {check, done} = checker()

const now = await goldens()
for (const k of ['deck', 'layouts']) {
  const was = JSON.parse(await readFile(path.join(GOLDEN_DIR, `${k}.json`), 'utf8'))
  const keys = [...new Set([...Object.keys(was), ...Object.keys(now[k])])]
  const bad = keys.find((key) => was[key] !== now[k][key])
  const n = keys.filter((key) => was[key] !== now[k][key]).length
  check(`${k}: all ${keys.length} cases identical`, !bad, bad ? `${n} differ, first ${bad}${was[bad] ? '' : ' (new)'}${now[k][bad] ? '' : ' (gone)'}` : '')
  check(`${k}: the cases are not all alike`, new Set(Object.values(was)).size > keys.length / 2)
}
done()
