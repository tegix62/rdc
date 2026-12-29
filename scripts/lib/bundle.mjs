/*
  Bundle a source file into node_modules/.cache/<folder>/<file> with esbuild and
  give back that path to import or read. One esm file for Node, errors only,
  unless the options say otherwise. The other options are esbuild's own.
  Tests run side by side: give each its own folder and file.
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'

const cache = path.join(path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url)))), 'node_modules', '.cache')

export async function buildTo(folder, file, options) {
  const outfile = path.join(cache, folder, file)
  await mkdir(path.dirname(outfile), {recursive: true})
  await build({bundle: true, format: 'esm', platform: 'node', logLevel: 'error', ...options, outfile})
  return outfile
}
