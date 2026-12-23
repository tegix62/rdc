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
import {useCallback, useEffect, useState} from 'react'
import {Box, Button, Card, Flex, Label, Select, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './rooms/RoomsTextInput'
import {RoomsTextArea} from './rooms/RoomsTextArea'
import {DEFAULT_DISCLAIMER} from '../lib/roomsWatermark'
import type {Env} from './rooms/Composer'
import {RoomScreen} from './rooms/RoomScreen'
import {BAR_H, useNarrow} from './rooms/narrow'
import {PasteScope} from './rooms/PasteScope'
import {Icon} from './rooms/ui/Icon'
import {RButton} from './rooms/ui/RButton'
import {FONT} from './rooms/ui/tokens'
import {NewRoomForm} from './rooms/NewRoomForm'
import {DesktopRoomList} from './rooms/DesktopRoomList'
import {PhoneHome} from './rooms/PhoneHome'

const SITE = 'https://rumeaudesign.co'
// On rumeaudesign.co itself (the standalone page, studio/standalone/rooms-admin.tsx) the calls are same-site, so Safari sends the Access cookie.
const API = typeof window !== 'undefined' && window.location.origin === SITE ? '/api/rooms-admin' : `${SITE}/api/rooms-admin`

type Room = Record<string, any> & {id: number; slug: string; company: string; status: string; rounds?: number}

class AccessError extends Error {}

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
    // Access answers a signed-out call with a redirect the browser blocks (CORS): looks like a network error.
    throw new AccessError('Not signed in to Cloudflare Access.')
  }
  if (r.status === 401 || r.status === 403) throw new AccessError('Not signed in to Cloudflare Access.')
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(body.error || `Failed (${r.status})`), {needsFresh: body.needsFresh === true})
  if ((rest.method ?? 'GET') !== 'GET') window.dispatchEvent(new Event('rooms-saved'))
  return body as T
}

/** "Saved" for a moment after any change went through, so a click that worked can be told from one that did nothing. */
function SavedToast() {
  const narrow = useNarrow()
  const [on, setOn] = useState(false)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const show = () => { setOn(true); clearTimeout(t); t = setTimeout(() => setOn(false), 1600) }
    window.addEventListener('rooms-saved', show)
    return () => { window.removeEventListener('rooms-saved', show); clearTimeout(t) }
  }, [])
  return <div data-saved aria-live="polite" style={{position: 'fixed', right: narrow ? 12 : 16, bottom: narrow ? BAR_H + 24 : 16, zIndex: 900, pointerEvents: 'none', background: '#1a1a1a', color: '#fff', font: `600 14px/18px ${FONT.head}`, padding: '8px 12px', display: on ? 'flex' : 'none', alignItems: 'center', gap: 6}}>{on && <>Saved<Icon name="check" /></>}</div>
}

/** Every button answers the pointer: a hover edge, a press, a visible keyboard focus. */
const FEEL = `
[data-rooms-root] summary[data-plain]::-webkit-details-marker{display:none}
[data-rooms-root] button:not(:disabled) { cursor: pointer; }
@media (hover: hover) { [data-rooms-root] button:not(:disabled):hover { box-shadow: inset 0 0 0 1px #1a1a1a !important; filter: brightness(.96) !important; } }
/* iOS zooms the page when a field under 16px gets focus */
/* (not checkboxes and radios: WebKit sizes their box from the font size, and they swell over their labels) */
@media (pointer: coarse) { [data-rooms-root] input:not([type=checkbox]):not([type=radio]), [data-rooms-root] textarea, [data-rooms-root] select { font-size: 16px !important; } }
@media (pointer: coarse) { [data-rooms-root] button, [data-rooms-root] select, [data-rooms-root] summary[data-plain] { min-height: 40px; } }
[data-rooms-root] button:not(:disabled):active { transform: translateY(1px) !important; filter: brightness(.9) !important; }
[data-rooms-root] button:focus-visible { outline: 2px solid #002885; outline-offset: 1px; }
`

/**
 * The shared look over the Sanity panels that are still reused (Manage, People, Words, Details, the composer's fields): ink text
 * with no gray, the two fonts, square corners, solid borders and no shadows. Plain parts (RButton and the rest) carry their own
 * inline styles and have no data-ui, so these rules never touch them. Cards with a tone (critical, caution, positive) keep their
 * own colours: an error stays an error.
 */
const LOOK = `
[data-rooms-root], [data-rooms-root] [data-ui="Card"]:not([data-tone="critical"]):not([data-tone="caution"]):not([data-tone="positive"]) {
  --card-fg-color: #1a1a1a !important; --card-muted-fg-color: #1a1a1a !important; --card-border-color: #1a1a1a !important;
  --card-shadow-outline-color: #1a1a1a !important; --card-shadow-umbra-color: transparent !important; --card-shadow-penumbra-color: transparent !important; --card-shadow-ambient-color: transparent !important;
}
[data-rooms-root] [data-ui="Text"], [data-rooms-root] [data-ui="TextArea__input"], [data-rooms-root] [data-ui="TextInput__input"], [data-rooms-root] [data-ui="Select"] select { font-family: 'Gothic A1', system-ui, -apple-system, 'Segoe UI', sans-serif !important; }
[data-rooms-root] [data-ui="Label"], [data-rooms-root] [data-ui="Heading"], [data-rooms-root] [data-ui="Button"] { font-family: 'Inter Tight', system-ui, -apple-system, 'Segoe UI', sans-serif !important; }
[data-rooms-root] [data-ui="Button"], [data-rooms-root] [data-ui="Card"], [data-rooms-root] [data-ui="TextArea__input"], [data-rooms-root] [data-ui="TextInput__input"], [data-rooms-root] [data-ui="Select"] select { border-radius: 0 !important; }
[data-rooms-root] [data-ui="Button"] { font-weight: 600 !important; }
`

/* ---------- small pieces ---------- */

function Field({label, value, onSave, multiline, placeholder}: {label: string; value: string; onSave: (v: string) => void; multiline?: boolean; placeholder?: string}) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const dirty = v !== value
  return (
    <Stack gap={2}>
      <Text size={1} weight="medium">{label}</Text>
      {multiline ? (
        <RoomsTextArea rows={3} value={v} placeholder={placeholder} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => dirty && onSave(v)} />
      ) : (
        <RoomsTextInput value={v} placeholder={placeholder} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => dirty && onSave(v)} />
      )}
    </Stack>
  )
}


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
    <div style={{position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.35)', display: 'grid', placeItems: 'center', padding: 16}}
      onClick={(e) => e.target === e.currentTarget && close(null)} onKeyDown={(e) => e.key === 'Escape' && close(null)}>
      <Card padding={3} border shadow={2} style={{width: req.kind === 'file' ? 'min(900px, 100%)' : 'min(460px, 100%)'}}>
        <Stack gap={3}>
          <Text size={1} weight="medium">{req.title}</Text>
          {req.kind === 'ask' && (
            <form onSubmit={(e) => { e.preventDefault(); close(value) }}>
              <Stack gap={3}>
                {req.long ? <RoomsTextArea rows={4} autoFocus value={value} onChange={(e) => setValue(e.currentTarget.value)} /> : <RoomsTextInput autoFocus value={value} onChange={(e) => setValue(e.currentTarget.value)} />}
                <Flex gap={2} justify="flex-end">
                  <Button mode="bleed" text="Cancel" onClick={() => close(null)} />
                  <Button type="submit" tone="primary" text="OK" />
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
                <img src={req.url} alt={req.title} style={{maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', background: '#f4f4f4'}} />
              ) : (
                <Text size={1} muted>{req.name} ({req.type || 'file'})</Text>
              )}
              <Flex gap={2} justify="flex-end">
                <Button as="a" href={req.url} download={req.name} mode="ghost" text="Download" />
                <Button text="Close" onClick={() => close(null)} />
              </Flex>
            </>
          )}
        </Stack>
      </Card>
    </div>
  )
}

/* ---------- the tool ---------- */

function RoomsTool() {
  const [rooms, setRooms] = useState<Room[] | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [scopeFor, setScopeFor] = useState<{room: Record<string, any> & {id: number}; text: string} | null>(null)
  const [roomNonce, setRoomNonce] = useState(0)
  useEffect(() => { setScopeFor((s) => (s && s.room.id !== selected ? null : s)) }, [selected])
  const [signedOut, setSignedOut] = useState(false)
  const [creating, setCreating] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const narrow = useNarrow()

  const fail = useCallback((e: unknown) => {
    if (e instanceof AccessError) setSignedOut(true)
    else setError(e instanceof Error ? e.message : String(e))
  }, [])

  const loadRooms = useCallback(async () => {
    try {
      setRooms(await api<Room[]>('/rooms'))
      setSignedOut(false)
    } catch (e) {
      fail(e)
    }
  }, [fail])
  useEffect(() => void loadRooms(), [loadRooms])

  if (signedOut)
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
            <Button as="a" target="_top" href={`${API}/signed-in?to=${encodeURIComponent(window.location.origin)}`} text="Sign in" tone="primary" />
            <Button mode="ghost" text="Retry" onClick={loadRooms} />
          </Flex>
        </Stack>
      </Box>
    )

  const inRoom = creating || showSettings || selected != null
  return (
    // Narrow: no scroll box inside the page. The whole page scrolls, so the sticky bars stick to the window (iOS Safari
    // mispaints sticky bars inside a nested scroller: blank bands, missing borders).
    <Flex data-rooms-root style={narrow ? {minHeight: '100%'} : {height: '100%', minHeight: 0}}>
      <style>{FEEL}{LOOK}</style>
      <SavedToast />
      {scopeFor && selected === scopeFor.room.id && <PasteScope env={composerEnv(scopeFor.room.id, fail)} room={scopeFor.room} initialText={scopeFor.text} reload={async () => { setRoomNonce((n) => n + 1) }} onClose={() => setScopeFor(null)} />}
      <AskHost />
      {/* On a phone the list and the room are two screens: the list until something is open, then the room with a way back. */}
      {narrow && !inRoom && (
        <Box flex={1} style={{minWidth: 0}}>
          <PhoneHome rooms={rooms} onNew={() => setCreating(true)} onSettings={() => { setShowSettings(true); setCreating(false) }}
            onOpen={(id) => { setSelected(id); setCreating(false); setShowSettings(false) }} />
        </Box>
      )}
      {!narrow && <DesktopRoomList rooms={rooms} selected={creating ? null : selected} settingsOpen={showSettings} onNew={() => setCreating(true)}
        onOpen={(id) => { setSelected(id); setCreating(false); setShowSettings(false) }} onSettings={() => { setShowSettings(true); setCreating(false) }} />}
      {(!narrow || inRoom) && <Box flex={1} style={{overflow: narrow ? 'visible' : 'auto', minWidth: 0}}>
        {narrow && (
          <Card data-back-bar borderBottom padding={1} style={{position: 'sticky', top: 0, zIndex: 5, height: BAR_H, boxSizing: 'border-box'}}>
            <Button fontSize={1} padding={2} mode="bleed" text="← Rooms" onClick={() => { setSelected(null); setCreating(false); setShowSettings(false) }} />
          </Card>
        )}
        {notice && (
          <div data-new-room-notice role="status" style={{display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', padding: '8px 12px', background: '#f4f4f4', color: '#1a1a1a', fontFamily: "'Gothic A1', system-ui, sans-serif", fontSize: 15}}>
            <span>{notice}</span>
            <button type="button" data-rfocus onClick={() => setNotice(null)} style={{all: 'unset', cursor: 'pointer', minHeight: 40, padding: '0 8px', fontFamily: "'Inter Tight', system-ui, sans-serif", fontWeight: 600, color: '#002885'}}>Dismiss</button>
          </div>
        )}
        {error && (
          <Card tone="critical" padding={3}>
            <Flex justify="space-between" gap={2}><Text size={1}>{error}</Text><Button fontSize={1} padding={1} mode="bleed" text="Dismiss" onClick={() => setError(null)} /></Flex>
          </Card>
        )}
        {creating ? (
          <NewRoomForm api={api} onFail={fail} onCancel={() => setCreating(false)} onCreated={async (id, n, scope) => {
          setCreating(false); setError(null); setNotice(n ?? null); await loadRooms(); setSelected(id)
          if (scope) { try { setScopeFor({room: (await api<{room: Record<string, any> & {id: number}}>(`/rooms/${id}`)).room, text: scope}) } catch (e) { fail(e) } }
        }} />
        ) : showSettings ? (
          <SettingsPanel onFail={fail} />
        ) : selected ? (
          <RoomScreen key={`${selected}:${roomNonce}`} id={selected} env={composerEnv(selected, fail)} onChanged={loadRooms} />
        ) : (
          <Box padding={4}><Text size={1} muted>Pick a room, or make a new one.</Text></Box>
        )}
      </Box>}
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
        <Button fontSize={1} padding={2} mode="ghost" text="Clear out removed files" disabled={!rep.removed.count} data-clear-removed
          onClick={async () => { if (!(await sure(`Delete the stored files of ${rep.removed.count} removed item${rep.removed.count === 1 ? '' : 's'}? This can’t be undone. Their numbers stay retired.`, 'Delete files'))) return; try { const r = await api<{cleared: number}>('/storage/clear-removed', {method: 'POST', json: {}}); setNote(`Cleared the files of ${r.cleared} item${r.cleared === 1 ? '' : 's'}.`); await load() } catch (e) { onFail(e) } }} />
      </Flex>
      <Text size={1}>{rep.unusedPictures.count ? `${rep.unusedPictures.count} mood-board ${rep.unusedPictures.count === 1 ? 'picture is' : 'pictures are'} on no update’s board, draft or sent.` : 'Every mood-board picture is on some update’s board.'}</Text>
      <Flex gap={2}>
        <Button fontSize={1} padding={2} mode="ghost" text="Remove pictures no update uses" disabled={!rep.unusedPictures.count} data-remove-unused
          onClick={async () => { if (!(await sure(`Remove ${rep.unusedPictures.count} picture${rep.unusedPictures.count === 1 ? '' : 's'} that are on no update’s board? Any you meant for a later update would need dropping again. Their files stay until you clear out removed files.`, 'Remove'))) return; try { const r = await api<{removed: number}>('/storage/remove-unused-pictures', {method: 'POST', json: {}}); setNote(`Removed ${r.removed} picture${r.removed === 1 ? '' : 's'}.`); await load() } catch (e) { onFail(e) } }} />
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
  useEffect(() => {
    api<{value: string | null}>('/settings/review_url').then((r) => setReview(r.value ?? '')).catch(onFail)
    api<{value: string | null}>('/settings/pay_url').then((r) => setPay(r.value ?? '')).catch(onFail)
    api<{value: string | null}>('/settings/disclaimer').then((r) => setDisclaimer(r.value || DEFAULT_DISCLAIMER)).catch(onFail)
    api('/templates').then(setTemplates).catch(onFail)
  }, [onFail])
  const phasesOf = (t: {phases_json?: string; phases?: string[]}) => t.phases ?? JSON.parse(t.phases_json || '[]')
  return (
    <Box padding={4}>
      <Stack gap={4} style={{maxWidth: 560}}>
        <Text weight="semibold">Settings &amp; templates</Text>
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
          <Text size={1} weight="medium">Job templates · one phase per line</Text>
          {templates.map((t) => (
            <Field key={t.name} label={t.name} multiline value={phasesOf(t).join('\n')}
              onSave={(v) => api('/templates', {method: 'POST', json: {name: t.name, phases: v.split('\n').map((x) => x.trim()).filter(Boolean)}}).then((ts) => { setTemplates(ts); setSaved(`${t.name} saved. New rooms use it; existing rooms keep their phases.`) }).catch(onFail)} />
          ))}
          <Flex><Button fontSize={1} padding={2} mode="ghost" text="New template" onClick={async () => {
            const name = (await ask('Template name (e.g. Merch drop)'))?.trim()
            if (name) api('/templates', {method: 'POST', json: {name, phases: ['Moodboard & discovery', 'Delivery']}}).then(setTemplates).catch(onFail)
          }} /></Flex>
        </Stack>
        {saved && <Text size={1} muted>{saved}</Text>}
      </Stack>
    </Box>
  )
}

export const roomsTool = {
  name: 'rooms',
  title: 'Rooms',
  component: RoomsTool,
}
