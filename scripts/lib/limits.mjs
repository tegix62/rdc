/*
  WHAT THE FOUR CHECKS ALLOW (scripts/limits.json), and the files they read. The checks are test-one-place, test-nothing-left,
  test-size and test-twins; docs/refactoring.md, "Keeping it from coming back", says what each is for.
*/
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

export const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))
export const LIMITS = JSON.parse(readFileSync(path.join(root, 'scripts/limits.json'), 'utf8'))

export const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8', maxBuffer: 64e6}).trimEnd()

/** Every file of the project: tracked, and new ones not ignored. */
export const files = () => git('ls-files', '--cached', '--others', '--exclude-standard').split('\n').filter((f) => existsSync(path.join(root, f)))
export const read = (file) => readFileSync(path.join(root, file), 'utf8')

/**
 * check() for a count against what is written down. More fails. Fewer fails too, so the written number only goes down:
 * the fix is to write the new one. `found` and `allowed` are {name: number}; `more` says what to do about a new one.
 */
export function ratchet({check}, what, found, allowed, more) {
  const names = [...new Set([...Object.keys(found), ...Object.keys(allowed)])].sort()
  const over = names.filter((n) => (found[n] ?? 0) > (allowed[n] ?? 0))
  const under = names.filter((n) => (found[n] ?? 0) < (allowed[n] ?? 0))
  const say = (list) => list.map((n) => `\n        ${n}: ${found[n] ?? 0}, written down ${allowed[n] ?? 0}`).join('')
  check(`${what}: nothing new`, !over.length, over.length ? `${more}${say(over)}` : '')
  check(`${what}: the list is up to date`, !under.length, under.length ? `good, there is less of it: lower these in scripts/limits.json${say(under)}` : '')
}
