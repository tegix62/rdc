/*
  Builds the site from a list of documents instead of from Sanity: a small stand-in for Sanity's query address answers the
  build's own queries (groq-js, the same language) from the list. The site's code is not changed: the one place that names
  the address is pointed at the stand-in while it is being built. Nothing is read from or written to the live dataset.
  Used by check-backup.mjs and check-publish.mjs.
*/
import http from 'node:http'
import path from 'node:path'
import {createRequire} from 'node:module'

export async function siteFromFile(root, docs, outDir) {
  const {parse, evaluate} = createRequire(path.join(root, 'studio/package.json'))('groq-js')
  const {build} = await import('astro')
  const seen = docs.filter((d) => !d._id.startsWith('drafts.') && !d._id.startsWith('versions.'))
  const asked = []
  const answer = async (query, params) => (await evaluate(parse(query, {params}), {dataset: seen, params})).get()
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x')
    let body = ''
    for await (const c of req) body += c
    let query = url.searchParams.get('query')
    let params = Object.fromEntries([...url.searchParams].filter(([k]) => k.startsWith('$')).map(([k, v]) => [k.slice(1), JSON.parse(v)]))
    if (!query && body) ({query, params = {}} = JSON.parse(body))
    try {
      if (!query) throw new Error(`not a query: ${req.method} ${url.pathname}`)
      asked.push(query)
      res.writeHead(200, {'Content-Type': 'application/json'}); res.end(JSON.stringify({ms: 0, query, result: await answer(query, params)}))
    } catch (e) {
      console.error(`stand-in: ${e.message}\n  ${String(query).slice(0, 300)}`)
      res.writeHead(400, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: {description: e.message}}))
    }
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  let pointed = false
  try {
    await build({root, outDir, logLevel: 'error', vite: {plugins: [{name: 'content-from-file', enforce: 'pre', transform(code, id) {
      if (!id.split('?')[0].endsWith('/src/lib/sanity.ts')) return
      const next = code.replace("  useCdn: false,\n", `  useCdn: false, useProjectHostname: false, apiHost: 'http://127.0.0.1:${server.address().port}',\n`)
      if (next !== code) pointed = true
      return next
    }}]}})
    if (!pointed || !asked.length) throw new Error('the site was not built from the file')
    return {queries: asked.length}
  } finally { server.close() }
}
