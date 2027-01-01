/*
  G3, SIZE: the project's lines of code are written down (scripts/limits.json). Going over fails until the same commit
  raises the number and says why there ("why"). Well under, it asks for the number to be lowered.
  Counted: .ts .tsx .js .mjs .astro .css, leaving out public/, docs/ and .min. files.
  Usage: node scripts/test-size.mjs
*/
import {checker} from './lib/check.mjs'
import {files, LIMITS, read} from './lib/limits.mjs'

const check = checker()
const lines = files()
  .filter((f) => /\.(ts|tsx|js|mjs|astro|css)$/.test(f) && !/^public\/|\.min\.|docs\//.test(f))
  .reduce((n, f) => n + (read(f).match(/\n/g)?.length ?? 0), 0)
const {max, why} = LIMITS.size
const SLACK = 300
check.check('no bigger than written down', lines <= max, `${lines} lines, ${max} allowed: remove something, or raise size.max in scripts/limits.json and say why`)
check.check('the number is up to date', lines >= max - SLACK, `${lines} lines: lower size.max in scripts/limits.json from ${max}`)
check.check('the number says why', typeof why === 'string' && why.length > 10)
console.log(`      ${lines} lines`)
check.done()
