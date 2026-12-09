/*
  D1 in the browser: sql.js (SQLite compiled to WebAssembly) behind the same
  prepare/bind/first/all/run/batch shape the real code uses. Mirrors
  scripts/lib/fake-d1.mjs, which does the same on node:sqlite for the tests.
*/
import type {Database} from 'sql.js'

// Real D1 refuses an undefined bind (D1_TYPE_ERROR); the demo must too, so such a bug shows here and not only in production.
const norm = (v: unknown) => {
  if (v === undefined) throw new Error("D1_TYPE_ERROR: Type 'undefined' not supported for value 'undefined'")
  return typeof v === 'boolean' ? (v ? 1 : 0) : v
}

export function d1(db: Database) {
  const rows = (text: string, params: unknown[]) => {
    const st = db.prepare(text)
    try {
      st.bind(params as any)
      const out: any[] = []
      while (st.step()) out.push(st.getAsObject())
      return out
    } finally {
      st.free()
    }
  }
  const stmt = (text: string, params: unknown[] = []): any => ({
    _text: text,
    _params: params,
    bind: (...v: unknown[]) => stmt(text, v.map(norm)),
    async first(col?: string) {
      const r = rows(text, params)[0]
      if (!r) return null
      return col ? r[col] : r
    },
    async all() {
      return {results: rows(text, params)}
    },
    async run() {
      rows(text, params)
      const changes = db.getRowsModified()
      const last = (db.exec('SELECT last_insert_rowid() AS id')[0]?.values[0]?.[0] as number) ?? 0
      return {success: true, meta: {changes, last_row_id: last}}
    },
  })
  return {
    prepare: (text: string) => stmt(text),
    async batch(stmts: any[]) {
      db.exec('BEGIN')
      try {
        const out = stmts.map((s) => ({results: rows(s._text, s._params)}))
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
  const store = new Map<string, {bytes: Uint8Array; contentType: string}>()
  return {
    store,
    async put(key: string, value: any, opts: any = {}) {
      const bytes = value instanceof Uint8Array ? value : new Uint8Array(await new Response(value).arrayBuffer())
      store.set(key, {bytes, contentType: opts.httpMetadata?.contentType || 'application/octet-stream'})
    },
    async get(key: string) {
      const o = store.get(key)
      if (!o) return null
      return {
        size: o.bytes.length,
        body: new Blob([o.bytes as BlobPart]).stream(),
        httpMetadata: {contentType: o.contentType},
        arrayBuffer: async () => o.bytes.slice().buffer,
      }
    },
    async delete(key: string) {
      store.delete(key)
    },
  }
}
