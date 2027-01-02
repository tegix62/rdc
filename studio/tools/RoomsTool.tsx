/*
  ROOMS: the Studio side of client rooms (/for/<company>).

  Talks to the site's admin Functions (/api/rooms-admin, src/lib/rooms/
  adminRoutes.ts), which sit behind Cloudflare Access: Chris's own login,
  no token in this bundle. Nothing here is stored in Sanity - rooms live in
  Cloudflare D1 and a private R2 bucket (rooms spec, approach B).

  Layout (one-screen spec 2026-12-09): rooms down the left; the room on the
  right as one screen - its updates in a strip, the selected update's form
  beside its live preview, the room-wide things in a drawer along the bottom.

  If Access isn't signed in (or set up - docs/rooms-setup.md), every call
  fails the same way; the tool says so and offers the sign-in link.
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {Box, Flex, Label, Select, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './rooms/RoomsTextInput'
import {RoomsTextArea} from './rooms/RoomsTextArea'
import {DEFAULT_DISCLAIMER} from '../lib/roomsWatermark'
import type {Env} from './rooms/Composer'
import {Field} from './rooms/Drawer'
import {RoomScreen} from './rooms/RoomScreen'
import {useNarrow} from './rooms/narrow'
import {BAR_H, ToolBar} from './ToolBar'
import {ListOver} from './DocList'
import {RoomList} from './rooms/RoomList'
import {Icon} from './icons'
import {COPY} from './rooms/ui/copy'
import {RButton, R_CSS} from './button'
import {Dialog} from './rooms/ui/Dialog'
import {buttonStyle} from './buttonStyle'
import {COLOR, FONT} from './look'
import {sayRetry, useRetry} from './rooms/retry'
import {NewRoomForm} from './rooms/NewRoomForm'

const SITE = 'https://rumeaudesign.co'
// On rumeaudesign.co itself (the standalone page, studio/standalone/rooms-admin.tsx) the calls are same-site, so Safari sends the Access cookie.
const API = typeof window !== 'undefined' && window.location.origin === SITE ? '/api/rooms-admin' : `${SITE}/api/rooms-admin`

type Room = Record<string, any> & {id: number; slug: string; company: string; status: string; rounds?: number}

class AccessError extends Error {}
class OfflineError extends Error {}

/** A signed-out call and a lost connection fail alike (Access answers with a redirect the browser blocks). A public file tells them apart. */
const reachable = async () => navigator.onLine !== false
  && fetch(`${SITE}/robots.txt?${Date.now()}`, {mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(8000)}).then(() => true, () => false)

async function api<T = any>(path: string, init: RequestInit & {json?: unknown} = {}): Promise<T> {
  const {json, ...rest} = init
  let r: Response
  try {
    r = await fetch(API + path, {
      credentials: 'include',
      ...rest,
      ...(json !== undefined ? {body: JSON.stringify(json), headers: {'Content-Type': 'application/json'}} : {}),
    })
  } catch {
    throw (await reachable()) ? new AccessError(COPY.common.signedOut) : new OfflineError(COPY.common.offline)
  }
  if (r.status === 401 || r.status === 403) throw new AccessError(COPY.common.signedOut)
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(body.error || `Failed (${r.status})`), {needsFresh: body.needsFresh === true})
  if ((rest.method ?? 'GET') !== 'GET') window.dispatchEvent(new Event('rooms-saved'))
  return body as T
}

const signInUrl = () => `${API}/signed-in?to=${encodeURIComponent(window.location.origin)}`

/** "Saved" for a moment after any change went through, so a click that worked can be told from one that did nothing. */
function SavedToast({top}: {/** a message has its place at the foot */ top: boolean}) {
  const narrow = useNarrow()
  const [on, setOn] = useState(false)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const show = () => { setOn(true); clearTimeout(t); t = setTimeout(() => setOn(false), 1600) }
    window.addEventListener('rooms-saved', show)
    return () => { window.removeEventListener('rooms-saved', show); clearTimeout(t) }
  }, [])
  return <div data-saved aria-live="polite" style={{position: 'fixed', right: narrow ? 12 : 16, ...(top ? {top: 16} : {bottom: narrow ? 72 : 16}), zIndex: 900, pointerEvents: 'none', background: COLOR.ink, color: COLOR.white, font: `600 14px/18px ${FONT.head}`, padding: '8px 12px', display: on ? 'flex' : 'none', alignItems: 'center', gap: 6}}>{on && <>Saved<Icon name="check" size={18} /></>}</div>
}

/** Every button answers the pointer: a hover edge, a press, a visible keyboard focus. */
const FEEL = `
[data-rooms-root] summary[data-plain]::-webkit-details-marker{display:none}
[data-rooms-root] button:not(:disabled) { cursor: pointer; }
@media (hover: hover) { [data-rooms-root] button:not(:disabled):not([data-rbutton]):not([data-rfocus]):hover { box-shadow: inset 0 0 0 1px ${COLOR.ink} !important; filter: brightness(.96) !important; }
[data-rooms-root] [data-rbutton]:not(:disabled):hover, [data-rooms-root] [data-rfocus]:not(:disabled):hover { filter: brightness(.93) !important; } }
/* iOS zooms the page when a field under 16px gets focus */
/* (not checkboxes and radios: WebKit sizes their box from the font size, and they swell over their labels) */
@media (pointer: coarse) { [data-rooms-root] input:not([type=checkbox]):not([type=radio]), [data-rooms-root] textarea, [data-rooms-root] select { font-size: 16px !important; } }
@media (pointer: coarse) { [data-rooms-root] button, [data-rooms-root] select, [data-rooms-root] summary[data-plain] { min-height: 40px; } }
[data-rooms-root] button:not(:disabled):active { transform: translateY(1px) !important; filter: brightness(.9) !important; }
[data-rooms-root] button:focus-visible { outline: 2px solid ${COLOR.navy}; outline-offset: 1px; }
`

/**
 * The shared look over the Sanity panels that are still reused (Manage, People, Words, Details, the composer's fields): ink text
 * with no gray, the two fonts, square corners, solid borders and no shadows. Plain parts (RButton and the rest) carry their own
 * inline styles and have no data-ui, so these rules never touch them. Cards with a tone (critical, caution, positive) keep their
 * own colours: an error stays an error.
 */
const LOOK = `
[data-rooms-root], [data-rooms-root] [data-ui="Card"]:not([data-tone="critical"]):not([data-tone="caution"]):not([data-tone="positive"]) {
  --card-fg-color: ${COLOR.ink} !important; --card-muted-fg-color: ${COLOR.ink} !important; --card-border-color: ${COLOR.ink} !important;
  --card-shadow-outline-color: ${COLOR.ink} !important; --card-shadow-umbra-color: transparent !important; --card-shadow-penumbra-color: transparent !important; --card-shadow-ambient-color: transparent !important;
}
[data-rooms-root] [data-ui="Text"], [data-rooms-root] [data-ui="TextArea__input"], [data-rooms-root] [data-ui="TextInput__input"], [data-rooms-root] [data-ui="Select"] select { font-family: 'Gothic A1', system-ui, -apple-system, 'Segoe UI', sans-serif !important; }
[data-rooms-root] [data-ui="Label"], [data-rooms-root] [data-ui="Heading"] { font-family: 'Inter Tight', system-ui, -apple-system, 'Segoe UI', sans-serif !important; }
[data-rooms-root] [data-ui="Card"], [data-rooms-root] [data-ui="TextArea__input"], [data-rooms-root] [data-ui="TextInput__input"], [data-rooms-root] [data-ui="Select"] select { border-radius: 0 !important; }
`

/* ---------- small pieces ---------- */

/* ---------- in-page questions (no browser pop-ups: they are blocked in some places and off-style everywhere) ---------- */

type AskReq =
  | {kind: 'ask'; title: string; initial: string; long: boolean; resolve: (v: string | null) => void}
  | {kind: 'sure'; title: string; ok: string; resolve: (v: boolean) => void}
  | {kind: 'file'; title: string; url: string; type: string; name: string}
let pushAsk: ((r: AskReq | null) => void) | null = null
const ask = (title: string, initial = '', long = false) =>
  new Promise<string | null>((resolve) => (pushAsk ? pushAsk({kind: 'ask', title, initial, long, resolve}) : resolve(null)))
/** what takes something away: the only answers in alert red */
const TAKES_AWAY = /^(Remove|Delete|Discard|Revoke|Replace|Turn off)/
const sure = (title: string, ok = 'Yes') => new Promise<boolean>((resolve) => (pushAsk ? pushAsk({kind: 'sure', title, ok, resolve}) : resolve(false)))

function AskHost() {
  const [req, setReq] = useState<AskReq | null>(null)
  const [value, setValue] = useState('')
  useEffect(() => {
    pushAsk = (r) => {
      setReq(r)
      if (r?.kind === 'ask') setValue(r.initial)
    }
    return () => void (pushAsk = null)
  }, [])
  if (!req) return null
  const close = (v: string | null | boolean) => {
    if (req.kind === 'ask') req.resolve(typeof v === 'string' ? v : null)
    if (req.kind === 'sure') req.resolve(v === true)
    setReq(null)
  }
  return (
    <Dialog label={req.title} width={req.kind === 'file' ? 900 : 460} onClose={() => close(null)}>
        <Stack gap={3}>
          <Text size={1} weight="medium">{req.title}</Text>
          {req.kind === 'ask' && (
            <form onSubmit={(e) => { e.preventDefault(); close(value) }}>
              <Stack gap={3}>
                {req.long ? <RoomsTextArea rows={4} autoFocus value={value} onChange={(e) => setValue(e.currentTarget.value)} /> : <RoomsTextInput autoFocus value={value} onChange={(e) => setValue(e.currentTarget.value)} />}
                <Flex gap={2} justify="flex-end">
                  <RButton small variant="quiet" onClick={() => close(null)}>Cancel</RButton>
                  <RButton small variant="primary" type="submit">OK</RButton>
                </Flex>
              </Stack>
            </form>
          )}
          {req.kind === 'sure' && (
            <Flex gap={2} justify="flex-end">
              <RButton onClick={() => close(false)} autoFocus>Cancel</RButton>
              <RButton variant="primary" confirm={TAKES_AWAY.test(req.ok)} onClick={() => close(true)}>{req.ok}</RButton>
            </Flex>
          )}
          {req.kind === 'file' && (
            <>
              {req.type.startsWith('image/') ? (
                <img src={req.url} alt={req.title} style={{maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', background: COLOR.gray}} />
              ) : (
                <Text size={1} muted>{req.name} ({req.type || 'file'})</Text>
              )}
              <Flex gap={2} justify="flex-end">
                <a data-rbutton href={req.url} download={req.name} style={buttonStyle('primary', 'rest')}>Download</a>
                <RButton small onClick={() => close(null)}>Close</RButton>
              </Flex>
            </>
          )}
        </Stack>
    </Dialog>
  )
}

/* ---------- the tool ---------- */

function RoomsTool() {
  const [rooms, setRooms] = useState<Room[] | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  /** what went wrong, over what he was doing: it never takes the place of his work */
  const [error, setError] = useState<{text: string; signIn?: boolean; retry?: boolean} | null>(null)
  const [creating, setCreating] = useState<false | 'room' | 'deck'>(false)
  const [showSettings, setShowSettings] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const closeList = useCallback(() => setListOpen(false), [])
  const narrow = useNarrow()

  const lost = useRef(false)
  const fail = useCallback((e: unknown) => {
    const signIn = e instanceof AccessError
    if (signIn || e instanceof OfflineError) lost.current = true
    setError({text: e instanceof Error ? e.message : String(e), signIn, retry: signIn || e instanceof OfflineError})
  }, [])

  const loadRooms = useCallback(async () => {
    try {
      setRooms(await api<Room[]>('/rooms'))
      setError((e) => (e?.retry ? null : e))
      if (lost.current) { lost.current = false; sayRetry() }
    } catch (e) {
      fail(e)
    }
  }, [fail])
  useEffect(() => void loadRooms(), [loadRooms])
  useEffect(() => {
    if (!error?.retry) return
    window.addEventListener('online', loadRooms)
    return () => window.removeEventListener('online', loadRooms)
  }, [error, loadRooms])

  // nothing has loaded yet: signing in is all there is to do
  if (error?.signIn && !rooms)
    return (
      <Box padding={4}>
        <Stack gap={3} style={{maxWidth: 520}}>
          <Text weight="semibold">Sign in to use Rooms</Text>
          <Text size={1} muted>
            Rooms are kept on Cloudflare, behind your Cloudflare Access login. Press Sign in, log in with Cloudflare, and you land straight back here. If it keeps
            failing, the Access setup in docs/rooms-setup.md (step 4) isn&rsquo;t finished.
          </Text>
          <Flex gap={2}>
            {/* target _top: when the Studio is shown inside Sanity's dashboard frame, Cloudflare's login page refuses to load in a frame and the screen goes blank */}
            <a target="_top" href={signInUrl()} data-rbutton style={buttonStyle('primary', 'rest')}>Sign in</a>
            <RButton small onClick={loadRooms}>Retry</RButton>
          </Flex>
        </Stack>
      </Box>
    )

  const inRoom = creating || showSettings || selected != null
  const openRoom = (id: number) => { setSelected(id); setCreating(false); setShowSettings(false); setListOpen(false) }
  const startNew = (deck: boolean) => { setCreating(deck ? 'deck' : 'room'); setShowSettings(false); setListOpen(false) }
  const openSettings = () => { setShowSettings(true); setCreating(false); setListOpen(false) }
  /* the bar's back: a phone goes to the list; a computer opens it over the room */
  const back = () => { if (narrow) { setSelected(null); setCreating(false); setShowSettings(false) } else setListOpen((o) => !o) }
  const list = {rooms, selected: creating ? null : selected, settingsOpen: showSettings, onOpen: openRoom, onNew: startNew, onSettings: openSettings}
  return (
    // Narrow: no scroll box inside the page. The whole page scrolls, so the sticky bars stick to the window (iOS Safari
    // mispaints sticky bars inside a nested scroller: blank bands, missing borders).
    <Flex data-rooms-root style={narrow ? {minHeight: '100%'} : {height: '100%', minHeight: 0, position: 'relative', isolation: 'isolate'}}>
      <style>{FEEL}{LOOK}{R_CSS}</style>
      <SavedToast top={!!error} />
      <AskHost />
      {/* On a phone the list and the room are two screens. On a computer the list stands alone until something is open. */}
      {!inRoom && <RoomList {...list} title={COPY.common.rooms} width={narrow ? '100%' : 280} />}
      {inRoom && <Box flex={1} style={{overflow: narrow ? 'visible' : 'auto', minWidth: 0}}>
        {creating ? (
          <>
            <ToolBar back={{label: COPY.common.rooms, onPress: back}} name={COPY.newRoom.title} />
            <NewRoomForm key={creating} deck={creating === 'deck'} api={api} onFail={fail} onCreated={async (id) => { setCreating(false); setError(null); await loadRooms(); setSelected(id) }} />
          </>
        ) : showSettings ? (
          <>
            <ToolBar back={{label: COPY.common.rooms, onPress: back}} name={COPY.home.settings} />
            <SettingsPanel onFail={fail} />
          </>
        ) : selected ? (
          <RoomScreen key={selected} id={selected} env={composerEnv(selected, fail)} onChanged={loadRooms} onBack={back} listOpen={listOpen} />
        ) : null}
      </Box>}
      {!narrow && inRoom && listOpen && <ListOver onClose={closeList} top={BAR_H}><RoomList {...list} /></ListOver>}
      {/* always in sight, over a dialog too, wherever the page is scrolled: above Send on a phone */}
      {error && (
        <div role="alert" data-problem style={{position: 'fixed', zIndex: 1010, ...(narrow ? {left: 0, right: 0, bottom: selected != null ? 70 : 0} : {right: 16, bottom: 72, width: 420}), boxSizing: 'border-box', background: COLOR.white, border: `1px solid ${COLOR.alert}`, padding: 12, display: 'flex', flexDirection: 'column', gap: 8}}>
          <span style={{font: `400 16px/24px ${FONT.body}`, color: COLOR.alert}}>{error.text}</span>
          <Flex gap={2} align="center" justify="flex-end">
            <RButton small={!narrow} variant="quiet" onClick={() => setError(null)}>Dismiss</RButton>
            {error.retry && <RButton small={!narrow} edge onClick={loadRooms}>{COPY.common.retry}</RButton>}
            {/* a new tab, so what is typed here stays */}
            {error.signIn && <a target="_blank" rel="noopener" href={signInUrl()} data-rbutton style={buttonStyle('primary', 'rest')}>{COPY.common.signIn}</a>}
          </Flex>
        </div>
      )}
    </Flex>
  )
}

/* ---------- new room ---------- */

/* ---------- one room: the room screen (rooms/RoomScreen.tsx) ---------- */

/** What the room screen needs from this tool: its calls, its in-page questions, and a way to show a room's pictures. */
const blobs = new Map<string, Promise<string>>()
/** Pictures are served by sketch number, and a reorder hands the numbers out again, so a room's cached pictures carry an epoch that a reorder bumps. */
const epochs = new Map<number, number>()
const composerEnv = (roomId: number, onFail: (e: unknown) => void): Env => ({
  api,
  sure,
  ask: (title, initial) => ask(title, initial),
  onFail,
  forgetPictures: () => { epochs.set(roomId, (epochs.get(roomId) ?? 0) + 1) },
  blob: (path) => {
    const key = `${roomId}:${epochs.get(roomId) ?? 0}${path}`
    if (!blobs.has(key)) {
      blobs.set(key, fetch(`${API}/rooms/${roomId}${path}`, {credentials: 'include'}).then(async (r) => {
        if (!r.ok) throw new Error('No such file.')
        return URL.createObjectURL(await r.blob())
      }))
      blobs.get(key)!.catch(() => blobs.delete(key))
    }
    return blobs.get(key)!
  },
})

/* ---------- settings ---------- */

const mb = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`)

/** What R2 holds that nothing shows: removed items' files, and pictures no update has on its board. Two buttons, never a timer. */
function StoragePanel({onFail}: {onFail: (e: unknown) => void}) {
  const [rep, setRep] = useState<{removed: {count: number; bytes: number}; unusedPictures: {count: number}} | null>(null)
  const [note, setNote] = useState('')
  const load = useCallback(() => api<NonNullable<typeof rep>>('/storage').then(setRep).catch(onFail), [onFail])
  useEffect(() => void load(), [load])
  if (!rep) return null
  return (
    <Stack gap={3} data-storage>
      <Text size={1} weight="medium">Storage</Text>
      <Text size={1}>{rep.removed.count ? `${rep.removed.count} removed ${rep.removed.count === 1 ? 'item still has its' : 'items still have their'} files stored (${mb(rep.removed.bytes)}). Nothing shows them.` : 'No removed items have files left in storage.'}</Text>
      <Flex gap={2}>
        <RButton small edge disabled={!rep.removed.count} data-clear-removed onClick={async () => { if (!(await sure(`Delete the stored files of ${rep.removed.count} removed item${rep.removed.count === 1 ? '' : 's'}? This can’t be undone. Their numbers stay retired.`, 'Delete files'))) return; try { const r = await api<{cleared: number}>('/storage/clear-removed', {method: 'POST', json: {}}); setNote(`Cleared the files of ${r.cleared} item${r.cleared === 1 ? '' : 's'}.`); await load() } catch (e) { onFail(e) } }}>Clear out removed files</RButton>
      </Flex>
      <Text size={1}>{rep.unusedPictures.count ? `${rep.unusedPictures.count} mood-board ${rep.unusedPictures.count === 1 ? 'picture is' : 'pictures are'} on no update’s board, draft or sent.` : 'Every mood-board picture is on some update’s board.'}</Text>
      <Flex gap={2}>
        <RButton small edge disabled={!rep.unusedPictures.count} data-remove-unused onClick={async () => { if (!(await sure(`Remove ${rep.unusedPictures.count} picture${rep.unusedPictures.count === 1 ? '' : 's'} that are on no update’s board? Any you meant for a later update would need dropping again. Their files stay until you clear out removed files.`, 'Remove'))) return; try { const r = await api<{removed: number}>('/storage/remove-unused-pictures', {method: 'POST', json: {}}); setNote(`Removed ${r.removed} picture${r.removed === 1 ? '' : 's'}.`); await load() } catch (e) { onFail(e) } }}>Remove pictures no update uses</RButton>
      </Flex>
      {note && <Text size={1} muted>{note}</Text>}
    </Stack>
  )
}

function SettingsPanel({onFail}: {onFail: (e: unknown) => void}) {
  const [disclaimer, setDisclaimer] = useState<string | null>(null)
  const [templates, setTemplates] = useState<{name: string; phases_json?: string; phases?: string[]}[]>([])
  const [saved, setSaved] = useState('')
  const [review, setReview] = useState<string | null>(null)
  const [pay, setPay] = useState<string | null>(null)
  const load = useCallback(() => {
    api<{value: string | null}>('/settings/review_url').then((r) => setReview(r.value ?? '')).catch(onFail)
    api<{value: string | null}>('/settings/pay_url').then((r) => setPay(r.value ?? '')).catch(onFail)
    api<{value: string | null}>('/settings/disclaimer').then((r) => setDisclaimer(r.value || DEFAULT_DISCLAIMER)).catch(onFail)
    api('/templates').then(setTemplates).catch(onFail)
  }, [onFail])
  useEffect(load, [load])
  useRetry(() => { if (disclaimer === null) load() })
  const phasesOf = (t: {phases_json?: string; phases?: string[]}) => t.phases ?? JSON.parse(t.phases_json || '[]')
  return (
    <Box style={{padding: 16}}>
      <Stack gap={4} style={{maxWidth: 560}}>
        {disclaimer !== null && (
          <Field label="Disclaimer under every sketch (applies to new uploads)" multiline value={disclaimer}
            onSave={(v) => api('/settings/disclaimer', {method: 'PUT', json: {value: v}}).then(() => { setDisclaimer(v); setSaved('Disclaimer saved.') }).catch(onFail)} />
        )}
        {review !== null && (
          <Field label="Google review link, for every room (a room's own link overrides it)" value={review}
            onSave={(v) => api('/settings/review_url', {method: 'PUT', json: {value: v.trim()}}).then(() => { setReview(v.trim()); setSaved('Review link saved. Every room without its own link uses it.') }).catch(onFail)} />
        )}
        {pay !== null && (
          <Field label="Payment link, for every room (a room's own link overrides it)" value={pay}
            onSave={(v) => api('/settings/pay_url', {method: 'PUT', json: {value: v.trim()}}).then(() => { setPay(v.trim()); setSaved('Payment link saved. Every room without its own link shows it as Pay.') }).catch(onFail)} />
        )}
        <StoragePanel onFail={onFail} />
        <Text size={1} muted>Watermark: a stand-in (your company name, tiled faintly) until you send your mark.</Text>
        <Stack gap={3}>
          <Text size={1} weight="medium">Job templates, one phase per line</Text>
          {templates.map((t) => (
            <Field key={t.name} label={t.name} multiline rows={phasesOf(t).length + 1} value={phasesOf(t).join('\n')}
              onSave={(v) => api('/templates', {method: 'POST', json: {name: t.name, phases: v.split('\n').map((x) => x.trim()).filter(Boolean)}}).then((ts) => { setTemplates(ts); setSaved(`${t.name} saved. New rooms use it; existing rooms keep their phases.`) }).catch(onFail)} />
          ))}
          <Flex><RButton small edge onClick={async () => {
            const name = (await ask('Template name (e.g. Merch drop)'))?.trim()
            if (name) api('/templates', {method: 'POST', json: {name, phases: ['Moodboard & discovery', 'Delivery']}}).then(setTemplates).catch(onFail)
          }}>New template</RButton></Flex>
        </Stack>
        {saved && <Text size={1} muted>{saved}</Text>}
      </Stack>
    </Box>
  )
}

export const roomsTool = {
  name: 'rooms',
  title: 'Presentation',
  component: RoomsTool,
}
