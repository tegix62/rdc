/*
  Two workflow properties that are easy to undo by accident and expensive
  when undone.

    deploy-studio   deploys the LIVE Studio (rumeau-design-co.sanity.studio),
                    which Chris uses daily. It used to run on every push to a
                    claude/** branch too, so unfinished work went live. Only
                    main may deploy it.

    site deploys    production runs on every Studio publish, so seconds count:
                    npm's download cache and `npm ci` (exact lockfile, no
                    re-resolving) on both site deploys.

  Read as text: the repo has no YAML parser, and these are single-line facts.

  Usage: node scripts/test-workflows.mjs
*/
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const wf = (name) => readFileSync(path.join(root, '.github/workflows', name), 'utf8')

let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}${detail ? ` - ${detail}` : ''}`)
  else {
    failures += 1
    console.log(`FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

// The branches line directly under `push:` (comments and blank lines skipped).
function pushBranches(text) {
  const lines = text.split('\n')
  const at = lines.findIndex((l) => /^\s{2}push:\s*$/.test(l))
  if (at < 0) return null
  for (const line of lines.slice(at + 1)) {
    if (/^\s*(#|$)/.test(line)) continue
    const m = line.match(/^\s+branches:\s*(.+?)\s*$/)
    return m ? m[1] : null
  }
  return null
}

// The setup-node step's `with:` block must hold `cache: npm`, and the first
// install must be `npm ci`.
function cachesNpm(text) {
  const setup = text.match(/uses: actions\/setup-node@v\d+\n(\s+with:\n(?:\s{10,}.*\n)+)/)
  const cache = Boolean(setup && /cache:\s*npm/.test(setup[1]))
  const firstInstall = text.match(/^\s+- run: (npm (?:ci|install)\b.*)$/m)
  return {cache, ci: firstInstall?.[1] === 'npm ci', install: firstInstall?.[1]}
}

const studio = pushBranches(wf('deploy-studio.yml'))
check('deploy-studio push branches are exactly [main]', studio === '[main]', `found ${studio}`)

for (const name of ['deploy-production.yml', 'deploy-pages.yml']) {
  const r = cachesNpm(wf(name))
  check(`${name} caches npm`, r.cache)
  check(`${name} installs with npm ci`, r.ci, `first install: ${r.install}`)
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
