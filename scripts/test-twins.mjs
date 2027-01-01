/*
  G4, TWINS: until E1 to E3 are done, some jobs have two pieces of code (scripts/limits.json "twins"). A branch that changes
  one of a pair must change the other, or say why not in a commit message, on a line of its own:
      Twin <name>: why only one side changed
  Looks at this branch's commits since it left main.
  Usage: node scripts/test-twins.mjs
*/
import {checker} from './lib/check.mjs'
import {git, LIMITS} from './lib/limits.mjs'

const check = checker()
let base
try {
  base = git('merge-base', 'origin/main', 'HEAD')
} catch {
  check.check('main is known here', false, 'git fetch --unshallow origin main (GitHub: checkout with fetch-depth: 0)')
  check.done()
}
const changed = git('diff', '--name-only', '--no-renames', base, 'HEAD').split('\n')
const messages = git('log', '--format=%B', `${base}..HEAD`)
const touched = (side) => changed.some((f) => side.some((s) => (s.endsWith('/') ? f.startsWith(s) : f === s)))
for (const [name, [one, other]] of Object.entries(LIMITS.twins)) {
  const a = touched(one)
  const b = touched(other)
  const said = new RegExp(`^Twin ${name}: \\S.{5,}`, 'm').test(messages)
  check.check(name, a === b || said, a === b ? '' : `only ${(a ? one : other).join(', ')} changed; change ${(a ? other : one).join(', ')} too, or add a commit line "Twin ${name}: why not"`)
}
check.done()
