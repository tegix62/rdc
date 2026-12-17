/*
  Keeps the screen awake while an upload runs (Screen Wake Lock API). Not every phone has it; when it is missing or
  refused the upload still runs and the panel says the screen may sleep. A lock is dropped when the page is hidden,
  so it is asked for again when the page comes back.
*/
type Sentinel = {release: () => Promise<void>}
export async function keepAwake(): Promise<{release: () => Promise<void>; held: boolean}> {
  const wl = (navigator as unknown as {wakeLock?: {request: (t: 'screen') => Promise<Sentinel>}}).wakeLock
  if (!wl) return {release: async () => {}, held: false}
  let sentinel: Sentinel | null = null
  let released = false
  try { sentinel = await wl.request('screen') } catch { return {release: async () => {}, held: false} }
  const again = async () => {
    if (released || document.visibilityState !== 'visible') return
    try { sentinel = await wl.request('screen') } catch { /* refused this time */ }
  }
  document.addEventListener('visibilitychange', again)
  return {
    held: true,
    release: async () => {
      released = true
      document.removeEventListener('visibilitychange', again)
      try { await sentinel?.release() } catch { /* already gone */ }
    },
  }
}
