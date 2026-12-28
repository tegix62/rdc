/*
  Starting the clickable Rooms demo (scripts/build-rooms-demo.mjs) in a test
  browser: its address, a call to its admin routes, and the wait for its rooms.
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))
export const DEMO = 'file://' + path.join(root, 'dist-demo/rooms-demo.html')
export const A = 'https://rumeaudesign.co/api/rooms-admin'

/** A call to the demo's admin routes, from inside the page. */
export const roomsCall = (page) => (p, method = 'GET', json) =>
  page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])

/** The rooms, once the demo has seeded them (Gristmill is the last one made). */
export async function seededRooms(page, call = roomsCall(page)) {
  let rooms = []
  for (let i = 0; i < 240; i++) {
    try { rooms = await call('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch { /* the demo is still starting */ }
    await page.waitForTimeout(500)
  }
  return rooms
}
