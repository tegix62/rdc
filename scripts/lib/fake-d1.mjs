/*
  A stand-in for a Cloudflare D1 binding, backed by node:sqlite in memory,
  with db/rooms.sql applied. Unlike the hand-rolled mocks in
  test-contact-function.mjs, this runs the real SQL - CHECKs, UNIQUEs and
  RETURNING behave as they will in D1 (both are SQLite).

  Shape mirrors D1: prepare(sql).bind(...v).first() | .all() | .run(),
  and batch(stmts) in one transaction.
*/
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const origEmit = process.emitWarning
process.emitWarning = (w, ...rest) => {
  if (String(w).includes('SQLite')) return
  return origEmit.call(process, w, ...rest)
}
const {DatabaseSync} = await import('node:sqlite')

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))
export const ROOMS_SQL = readFileSync(path.join(root, 'db/rooms.sql'), 'utf8')

export function fakeD1(sql = ROOMS_SQL) {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON;')
  db.exec(sql)
  // Real D1 refuses an undefined bind (D1_TYPE_ERROR); the fake must too, or a bug like that only shows in production.
  const norm = (v) => {
    if (v === undefined) throw new Error("D1_TYPE_ERROR: Type 'undefined' not supported for value 'undefined'")
    return typeof v === 'boolean' ? (v ? 1 : 0) : v
  }
  const stmt = (text, params = []) => ({
    _text: text,
    _params: params,
    bind: (...v) => stmt(text, v.map(norm)),
    async first(col) {
      const row = db.prepare(text).get(...params)
      if (!row) return null
      return col ? row[col] : {...row}
    },
    async all() {
      return {results: db.prepare(text).all(...params).map((r) => ({...r}))}
    },
    async run() {
      const r = db.prepare(text).run(...params)
      return {success: true, meta: {changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid)}}
    },
  })
  return {
    raw: db,
    exec: (s) => db.exec(s),
    prepare: (text) => stmt(text),
    async batch(stmts) {
      db.exec('BEGIN')
      try {
        const out = []
        for (const s of stmts) {
          const p = db.prepare(s._text)
          out.push(/^\s*(select|insert[\s\S]*returning|update[\s\S]*returning)/i.test(s._text)
            ? {results: p.all(...s._params).map((r) => ({...r}))}
            : (p.run(...s._params), {results: []}))
        }
        db.exec('COMMIT')
        return out
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
}

export function memBucket() {
  const store = new Map()
  return {
    store,
    async put(key, value, opts = {}) {
      let bytes
      if (value instanceof Uint8Array) bytes = value
      else if (typeof value === 'string') bytes = new TextEncoder().encode(value)
      else bytes = new Uint8Array(await new Response(value).arrayBuffer())
      store.set(key, {bytes, contentType: opts.httpMetadata?.contentType || 'application/octet-stream'})
    },
    async get(key) {
      const o = store.get(key)
      if (!o) return null
      return {
        size: o.bytes.length,
        body: new Blob([o.bytes]).stream(),
        httpMetadata: {contentType: o.contentType},
        arrayBuffer: async () => o.bytes.buffer.slice(o.bytes.byteOffset, o.bytes.byteOffset + o.bytes.byteLength),
      }
    },
    async delete(key) { store.delete(key) },
    async head(key) { const o = store.get(key); return o ? {size: o.bytes.length} : null },
  }
}

export function checker() {
  let failures = 0
  const check = (name, ok, detail = '') => {
    if (!ok) failures++
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
  }
  const throws = async (fn) => { try { await fn(); return false } catch { return true } }
  const done = () => { console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0) }
  return {check, throws, done}
}
