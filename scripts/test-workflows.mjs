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

/*
  Since the trial Studio (Studio stage 2 prep): claude/** branches deploy
  again, but to rumeau-design-co-trial.sanity.studio, never the live host.
  The host comes from SANITY_STUDIO_HOST, which sanity.cli.ts reads, and is
  the live one only for main.
*/
const studioWf = wf('deploy-studio.yml')
const studio = pushBranches(studioWf)
check("deploy-studio runs on main and claude/**", studio === "[main, 'claude/**']", `found ${studio}`)
check(
  'only main deploys to the live host',
  /SANITY_STUDIO_HOST: \$\{\{ github\.ref_name == 'main' && 'rumeau-design-co' \|\| 'rumeau-design-co-trial' \}\}/.test(studioWf),
)
check(
  'the post-deploy checks look at the host just deployed',
  /STUDIO_URL: https:\/\/\$\{\{ github\.ref_name == 'main' && 'rumeau-design-co' \|\| 'rumeau-design-co-trial' \}\}\.sanity\.studio/.test(studioWf) && !/curl[^\n]*rumeau-design-co\.sanity\.studio/.test(studioWf),
)
const cli = readFileSync(path.join(root, 'studio/sanity.cli.ts'), 'utf8')
check('sanity.cli.ts takes its host from SANITY_STUDIO_HOST', /studioHost: process\.env\.SANITY_STUDIO_HOST \|\| 'rumeau-design-co'/.test(cli))

for (const name of ['deploy-production.yml', 'deploy-pages.yml']) {
  const r = cachesNpm(wf(name))
  check(`${name} caches npm`, r.cache)
  check(`${name} installs with npm ci`, r.ci, `first install: ${r.install}`)
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
