/*
  ROOMS: the Studio side of client rooms (/for/<company>).

  Talks to the site's admin Functions (/api/rooms-admin, src/lib/rooms/
  adminRoutes.ts), which sit behind Cloudflare Access: Chris's own login,
  no token in this bundle. Nothing here is stored in Sanity - rooms live in
  Cloudflare D1 and a private R2 bucket (rooms spec, approach B).

  Layout, from the prototype Chris reviewed: rooms down the left; the room on
  the right - header with status and links, then phases | the selected
  phase's items | notes. Details, people, moodboard and settings follow.
  First pass; expected to be overhauled once used.

  If Access isn't signed in (or set up - docs/rooms-setup.md), every call
  fails the same way; the tool says so and offers the sign-in link.
*/
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {Badge, Box, Button, Card, Checkbox, Flex, Grid, Label, Select, Stack, Text, TextArea, TextInput} from '@sanity/ui'
import {useClient} from 'sanity'
import {DEFAULT_DISCLAIMER, makeClientVersion} from '../lib/roomsWatermark'
import {Composer, type Env} from './rooms/Composer'
import {WordsPanel} from './rooms/WordsPanel'

const SITE = 'https://rumeaudesign.co'
const API = `${SITE}/api/rooms-admin`

type Room = Record<string, any> & {id: number; slug: string; company: string; status: string; rounds?: number}
type Person = {id: number; name: string; email: string | null; revoked: number; first_opened_at: string | null}
type Phase = {id: number; name: string; position: number; status: string}
type Item = {id: number; phase_id: number; kind: string; number: number; caption: string | null; url: string | null; deleted?: number}
type Note = {
  id: number; kind: string; source: string; status: string; body: string; author_person_id: number | null; phase_id: number | null;
  scope_note: string | null; supersedes_id: number | null; supersededBy: number | null; confirmed_by_person_id: number | null; confirmed_at: string | null;
  created_at: string; itemNumbers: number[]
}
type Block = {block_id: string; number: number; title: string | null; anchor: number}
type Full = {room: Room; people: Person[]; phases: Phase[]; items: Item[]; notes: Note[]; board: Block[]}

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
  if (!r.ok) throw new Error(body.error || `Failed (${r.status})`)
  return body as T
}

const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '')
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60)
const numbersIn = (s: string) => [...new Set([...s.matchAll(/#(\d+)/g)].map((m) => Number(m[1])))]
const KIND = {note: 'Note', decision: 'Decision', change_request: 'Change request'} as Record<string, string>

/* ---------- small pieces ---------- */

function Section({title, right, children}: {title: string; right?: React.ReactNode; children: React.ReactNode}) {
  return (
    <Card borderTop>
      <Flex align="center" justify="space-between" paddingX={3} paddingY={2} gap={2}>
        <Label size={1} muted>{title}</Label>
        {right}
      </Flex>
      <Box paddingX={3} paddingBottom={3}>{children}</Box>
    </Card>
  )
}

function Field({label, value, onSave, multiline, placeholder}: {label: string; value: string; onSave: (v: string) => void; multiline?: boolean; placeholder?: string}) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const dirty = v !== value
  return (
    <Stack gap={2}>
      <Text size={1} weight="medium">{label}</Text>
      {multiline ? (
        <TextArea rows={3} value={v} placeholder={placeholder} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => dirty && onSave(v)} />
      ) : (
        <TextInput value={v} placeholder={placeholder} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => dirty && onSave(v)} />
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
const sure = (title: string, ok = 'Yes') => new Promise<boolean>((resolve) => (pushAsk ? pushAsk({kind: 'sure', title, ok, resolve}) : resolve(false)))
const showFile = (title: string, url: string, type: string, name: string) => pushAsk?.({kind: 'file', title, url, type, name})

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
                {req.long ? <TextArea rows={4} autoFocus value={value} onChange={(e) => setValue(e.currentTarget.value)} /> : <TextInput autoFocus value={value} onChange={(e) => setValue(e.currentTarget.value)} />}
                <Flex gap={2} justify="flex-end">
                  <Button mode="bleed" text="Cancel" onClick={() => close(null)} />
                  <Button type="submit" tone="primary" text="OK" />
                </Flex>
              </Stack>
            </form>
          )}
          {req.kind === 'sure' && (
            <Flex gap={2} justify="flex-end">
              <Button mode="bleed" text="Cancel" onClick={() => close(false)} autoFocus />
              <Button tone="critical" text={req.ok} onClick={() => close(true)} />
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
  const [signedOut, setSignedOut] = useState(false)
  const [creating, setCreating] = useState(false)
  const [showSettings, setShowSettings] = useState(false)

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
            Rooms are kept on Cloudflare, behind your Cloudflare Access login. Open the sign-in link, sign in, then come back and retry. If it keeps
            failing, the Access setup in docs/rooms-setup.md (step 4) isn&rsquo;t finished.
          </Text>
          <Flex gap={2}>
            <Button as="a" href={`${API}/rooms`} target="_blank" rel="noopener" text="Sign in (opens a tab)" tone="primary" />
            <Button mode="ghost" text="Retry" onClick={loadRooms} />
          </Flex>
        </Stack>
      </Box>
    )

  return (
    <Flex style={{height: '100%', minHeight: 0}}>
      <AskHost />
      <Card borderRight style={{width: 220, flex: 'none', overflow: 'auto'}}>
        <Flex align="center" justify="space-between" paddingX={3} paddingY={2}>
          <Label size={1} muted>Rooms</Label>
          <Button fontSize={1} padding={2} mode="ghost" text="New room" onClick={() => setCreating(true)} />
        </Flex>
        {rooms === null && <Box padding={3}><Text size={1} muted>Loading…</Text></Box>}
        {rooms?.length === 0 && <Box padding={3}><Text size={1} muted>No rooms yet.</Text></Box>}
        {rooms?.map((r) => (
          <Card key={r.id} as="button" padding={3} borderTop selected={r.id === selected && !creating && !showSettings}
            onClick={() => { setSelected(r.id); setCreating(false); setShowSettings(false) }} style={{width: '100%', textAlign: 'left'}}>
            <Flex justify="space-between" gap={2}>
              <Text size={1} weight="medium" textOverflow="ellipsis">{r.company}</Text>
              <Text size={0} muted>{r.status}</Text>
            </Flex>
          </Card>
        ))}
        <Card as="button" padding={3} borderTop selected={showSettings} onClick={() => { setShowSettings(true); setCreating(false) }} style={{width: '100%', textAlign: 'left'}}>
          <Text size={1} muted>Settings &amp; templates</Text>
        </Card>
      </Card>
      <Box flex={1} style={{overflow: 'auto', minWidth: 0}}>
        {error && (
          <Card tone="critical" padding={3}>
            <Flex justify="space-between" gap={2}><Text size={1}>{error}</Text><Button fontSize={1} padding={1} mode="bleed" text="Dismiss" onClick={() => setError(null)} /></Flex>
          </Card>
        )}
        {creating ? (
          <NewRoom onFail={fail} onCreated={async (id) => { setCreating(false); await loadRooms(); setSelected(id) }} />
        ) : showSettings ? (
          <SettingsPanel onFail={fail} />
        ) : selected ? (
          <RoomEditor key={selected} id={selected} onFail={fail} onChanged={loadRooms} />
        ) : (
          <Box padding={4}><Text size={1} muted>Pick a room, or make a new one.</Text></Box>
        )}
      </Box>
    </Flex>
  )
}

/* ---------- new room ---------- */

function NewRoom({onCreated, onFail}: {onCreated: (id: number) => void; onFail: (e: unknown) => void}) {
  const [company, setCompany] = useState('')
  const [slug, setSlug] = useState('')
  const [touched, setTouched] = useState(false)
  const [templates, setTemplates] = useState<{name: string}[]>([])
  const [template, setTemplate] = useState('Brand identity')
  const [status, setStatus] = useState('pitch')
  const [busy, setBusy] = useState(false)
  useEffect(() => void api('/templates').then(setTemplates).catch(onFail), [onFail])
  const s = touched ? slug : slugify(company)
  return (
    <Box padding={4}>
      <Stack gap={3} style={{maxWidth: 440}}>
        <Text weight="semibold">New room</Text>
        <Stack gap={2}><Text size={1} weight="medium">Company</Text><TextInput value={company} onChange={(e) => setCompany(e.currentTarget.value)} placeholder="Halfmoon Coffee" /></Stack>
        <Stack gap={2}>
          <Text size={1} weight="medium">Address</Text>
          <TextInput prefix={<Box padding={2}><Text size={1} muted>/for/</Text></Box>} value={s} onChange={(e) => { setTouched(true); setSlug(slugify(e.currentTarget.value)) }} />
        </Stack>
        <Stack gap={2}>
          <Text size={1} weight="medium">Template</Text>
          <Select value={template} onChange={(e) => setTemplate(e.currentTarget.value)}>
            {(templates.length ? templates : [{name: 'Brand identity'}]).map((t) => <option key={t.name}>{t.name}</option>)}
          </Select>
        </Stack>
        <Stack gap={2}>
          <Text size={1} weight="medium">Starts as</Text>
          <Select value={status} onChange={(e) => setStatus(e.currentTarget.value)}>
            <option value="pitch">Pitch (selected portfolio work only)</option>
            <option value="active">Active job (first phase current)</option>
          </Select>
        </Stack>
        <Flex>
          <Button tone="primary" text={busy ? 'Making…' : 'Make room'} disabled={busy || !company.trim() || s.length < 2}
            onClick={async () => {
              setBusy(true)
              try {
                const r = await api<Room>('/rooms', {method: 'POST', json: {company: company.trim(), slug: s, templateName: template, status}})
                onCreated(r.id)
              } catch (e) { onFail(e) } finally { setBusy(false) }
            }} />
        </Flex>
      </Stack>
    </Box>
  )
}

/* ---------- one room ---------- */

function RoomEditor({id, onFail, onChanged}: {id: number; onFail: (e: unknown) => void; onChanged: () => void}) {
  const [data, setData] = useState<Full | null>(null)
  const [phaseId, setPhaseId] = useState<number | null>(null)
  const [newLink, setNewLink] = useState<{name: string; link: string} | null>(null)
  const [busy, setBusy] = useState('')
  const [composing, setComposing] = useState<number | null>(null)
  const [showWords, setShowWords] = useState(false)
  const [reviewDefault, setReviewDefault] = useState<string | null>(null) // the one link in Settings, used by any room without its own
  useEffect(() => void api<{value: string | null}>('/settings/review_url').then((r) => setReviewDefault(r.value || null)).catch(() => {}), [])

  const load = useCallback(async () => {
    try {
      const d = await api<Full>(`/rooms/${id}`)
      setData(d)
      setPhaseId((cur) => cur && d.phases.some((p) => p.id === cur) ? cur : (d.phases.find((p) => p.status === 'current') ?? d.phases[0])?.id ?? null)
    } catch (e) { onFail(e) }
  }, [id, onFail])
  useEffect(() => void load(), [load])

  const run = useCallback(async (label: string, fn: () => Promise<unknown>, refreshList = false) => {
    setBusy(label)
    try {
      await fn()
      await load()
      if (refreshList) onChanged()
    } catch (e) { onFail(e) } finally { setBusy('') }
  }, [load, onChanged, onFail])

  if (!data) return <Box padding={4}><Text size={1} muted>Loading…</Text></Box>
  if (composing != null) return <Composer env={composerEnv(id, onFail)} roomId={id} updateId={composing} onBack={() => { setComposing(null); load() }} />
  const {room, people, phases, items, notes, board} = data
  const patch = (fields: Record<string, unknown>) => run('Saving', () => api(`/rooms/${id}`, {method: 'PATCH', json: fields}), 'company' in fields)
  const setStatus = (s: string) => run('Saving', () => api(`/rooms/${id}/status`, {method: 'POST', json: {status: s}}), true)
  const live = items.filter((i) => !i.deleted)
  const phase = phases.find((p) => p.id === phaseId) ?? null
  const phaseItems = live.filter((i) => i.phase_id === phaseId)
  const personName = (pid: number | null) => (pid == null ? 'Chris' : people.find((p) => p.id === pid)?.name ?? 'Client')
  const url = `${SITE}/for/${room.slug}`

  return (
    <Stack>
      {/* header */}
      <Flex align="center" gap={2} padding={3} wrap="wrap">
        <Text size={2} weight="semibold">{room.company}</Text>
        <Badge>{room.status}</Badge>
        <Text size={1} muted>/for/{room.slug}</Text>
        <Box flex={1} />
        {busy && <Text size={1} muted>{busy}…</Text>}
        <Button fontSize={1} padding={2} tone="primary" mode="ghost" text="Open as a client" title="Opens the room the way a client sees it. No need to add yourself; it never emails you." onClick={async () => {
          const w = window.open('', '_blank') // opened first so the browser lets the tab through
          try {
            const r = await api<{link: string}>(`/rooms/${id}/preview-link`, {method: 'POST', json: {}})
            if (w) w.location.href = r.link
            else window.location.href = r.link
          } catch (e) {
            w?.close()
            onFail(e)
          }
        }} />
        {room.status === 'pitch' && <Button fontSize={1} padding={2} tone="primary" text="Start the job" onClick={() => setStatus('active')} />}
        {room.status === 'active' && <Button fontSize={1} padding={2} mode="ghost" text="Close room" onClick={async () => (await sure('Close the room? Clients keep final files, the rounds as a memento and a read-only ledger. Looms, moodboard and input go.', 'Close room')) && setStatus('closed')} />}
        {room.status === 'closed' && <Button fontSize={1} padding={2} mode="ghost" text="Reopen" onClick={() => setStatus('active')} />}
        {room.status !== 'off' && <Button fontSize={1} padding={2} mode="ghost" text="Turn off" onClick={async () => (await sure('Turn the room off? Every link shows only “This room is closed.”', 'Turn off')) && setStatus('off')} />}
        {room.status === 'off' && <Button fontSize={1} padding={2} mode="ghost" text="Turn back on (closed)" onClick={() => setStatus('closed')} />}
      </Flex>

      {/* people */}
      <Section title="People" right={<AddPerson onAdd={(name, email) => run('Adding', async () => {
        const r = await api<{person: Person; link: string}>(`/rooms/${id}/people`, {method: 'POST', json: {name, email: email || undefined}})
        setNewLink({name, link: r.link})
      })} />}>
        {newLink && (
          <Card tone="positive" padding={3} marginBottom={2} border>
            <Stack gap={2}>
              <Text size={1}>{newLink.name}&rsquo;s personal link. It is shown once only; copy it now and text it to them.</Text>
              <Flex gap={2}>
                <Box flex={1}><TextInput readOnly value={newLink.link} onFocus={(e) => e.currentTarget.select()} /></Box>
                <Button text="Copy" onClick={() => navigator.clipboard.writeText(newLink.link)} />
                <Button mode="bleed" text="Done" onClick={() => setNewLink(null)} />
              </Flex>
            </Stack>
          </Card>
        )}
        {people.length === 0 && <Text size={1} muted>No one invited yet. Add a person to get their link.</Text>}
        <Stack gap={2}>
          {people.map((p) => (
            <Flex key={p.id} align="center" gap={3}>
              <Text size={1} weight="medium" style={{textDecoration: p.revoked ? 'line-through' : undefined}}>{p.name}</Text>
              <Text size={1} muted>{p.email || ''}</Text>
              <Text size={1} muted>{p.revoked ? 'revoked' : p.first_opened_at ? `opened ${day(p.first_opened_at)}` : 'hasn’t opened yet'}</Text>
              <Box flex={1} />
              {!p.revoked && <Button fontSize={1} padding={1} mode="bleed" text="Revoke" onClick={async () => (await sure(`Revoke ${p.name}'s link? It stops working at once.`, 'Revoke')) && run('Revoking', () => api(`/people/${p.id}/revoke`, {method: 'POST', json: {}}))} />}
            </Flex>
          ))}
        </Stack>
        <Box marginTop={2}><Text size={0} muted>Lost a link? Revoke it and add the person again for a new one. Open the room yourself: {url} (needs a person&rsquo;s link).</Text></Box>
      </Section>

      {/* phases | items | notes */}
      {room.status !== 'pitch' || phases.length ? (
        <Card borderTop>
          <Grid style={{gridTemplateColumns: 'minmax(170px, 210px) minmax(0, 1fr) minmax(250px, 320px)'}}>
            <PhasesPane phases={phases} selected={phaseId} onSelect={setPhaseId} run={run} roomId={id} roomStatus={room.status} />
            <ItemsPane roomId={id} phase={phase} items={phaseItems} run={run} onFail={onFail} />
            <NotesPane roomId={id} phaseId={phaseId} notes={notes} personName={personName} run={run} />
          </Grid>
        </Card>
      ) : null}

      {room.status !== 'pitch' && phases.length > 0 && <UpdatesSection roomId={id} phaseId={phaseId} onOpen={setComposing} onFail={onFail} />}

      {room.status !== 'pitch' && (
        <Section title="Words and order" right={<Button fontSize={1} padding={2} mode="ghost" text={showWords ? 'Hide words and order' : 'Show words and order'} onClick={() => setShowWords(!showWords)} />}>
          {showWords ? <WordsPanel env={composerEnv(id, onFail)} roomId={id} onChanged={load} /> : <Text size={1} muted>The running order new updates start from, setups, phases, and the words the room says around the pictures.</Text>}
        </Section>
      )}

      {/* details */}
      <Section title="Room details">
        <Grid gap={3} style={{gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))'}}>
          <Field label="Company" value={room.company} onSave={(v) => v.trim() && patch({company: v.trim()})} />
          <Field label="Your note at the top" multiline value={room.intro ?? ''} onSave={(v) => patch({intro: v || null})} placeholder="Round one is up: text me the numbers that catch your eye." />
          <Field label="Scope: final deliverables" multiline value={room.scope_deliverables ?? ''} onSave={(v) => patch({scope_deliverables: v || null})} />
          <Field label="Scope: revisions included" multiline value={room.scope_revisions ?? ''} onSave={(v) => patch({scope_revisions: v || null})} />
          <Field label="Scope: process vs. final (contract wording)" multiline value={room.scope_process_line ?? ''} onSave={(v) => patch({scope_process_line: v || null})} />
          <Stack gap={3}>
            <Field label="Google review link (leave empty to use the default from Settings)" value={room.review_url ?? ''} onSave={(v) => patch({review_url: v || null})} placeholder={reviewDefault ?? ''} />
            <Flex gap={2} align="center" as="label">
              <Checkbox checked={!!room.ask_visible} onChange={(e) => patch({ask_visible: e.currentTarget.checked ? 1 : 0})} />
              <Text size={1}>Show the review and referral ask in the room{room.review_url || reviewDefault ? '' : ' (add a review link first: here, or once in Settings)'}</Text>
            </Flex>
            <Field label="Room turns off on (optional, YYYY-MM-DD)" value={(room.expires_at ?? '').slice(0, 10)} onSave={(v) => patch({expires_at: v ? new Date(v + 'T23:59:59Z').toISOString() : null})} />
          </Stack>
        </Grid>
        {room.status === 'pitch' && <Box marginTop={3}><PitchPicker value={room.pitch_refs_json} onSave={(ids) => patch({pitch_refs_json: JSON.stringify(ids)})} /></Box>}
      </Section>

      {/* moodboard: the Are.na link, its pieces and anchors, all here. Clients see it in the first phase. */}
      <Section title={`Moodboard${board.length ? ` · ${board.filter((b) => !(b as any).retired).length} pieces` : ''}`}
        right={<Button fontSize={1} padding={2} mode="ghost" text="Refresh from Are.na" disabled={!room.arena_channel} onClick={() => run('Reading Are.na', async () => {
          const r = await api<{result: string}>(`/rooms/${id}/arena/refresh`, {method: 'POST', json: {}})
          if (r.result === 'failed') throw new Error('Are.na didn’t answer properly; the last good copy stays up.')
        })} />}>
        <Box marginBottom={3}>
          <Field label="Are.na channel URL (shows in the first phase)" value={room.arena_channel ?? ''} onSave={(v) => patch({arena_channel: v || null})} placeholder="https://www.are.na/you/channel" />
        </Box>
        {board.length === 0 ? (
          <Text size={1} muted>{room.arena_channel ? 'Not read yet. Refresh, or it reads itself when a client opens the room.' : 'Paste the channel link above.'}</Text>
        ) : (
          <Stack gap={2}>
            <Text size={1} muted>Anchors (up to 3) show first and large. Click numbers to set them.</Text>
            <Flex gap={1} wrap="wrap">
              {board.filter((b) => !(b as any).retired).map((b) => (
                <Button key={b.block_id} fontSize={1} padding={2} mode={b.anchor ? 'default' : 'ghost'} tone={b.anchor ? 'primary' : 'default'} text={String(b.number)} title={b.title ?? ''}
                  onClick={() => {
                    const cur = board.filter((x) => x.anchor).map((x) => x.block_id)
                    const next = b.anchor ? cur.filter((x) => x !== b.block_id) : [...cur, b.block_id]
                    if (next.length > 3) return onFail(new Error('Three anchors at most.'))
                    run('Saving', () => api(`/rooms/${id}/arena/anchors`, {method: 'POST', json: {blockIds: next}}))
                  }} />
              ))}
            </Flex>
          </Stack>
        )}
      </Section>

      <ReferralsAndFeedback roomId={id} onFail={onFail} />
    </Stack>
  )
}

/** What the composer needs from this tool: its calls, its in-page questions, and a way to show a room's pictures. */
const blobs = new Map<string, Promise<string>>()
const composerEnv = (roomId: number, onFail: (e: unknown) => void): Env => ({
  api,
  sure,
  ask: (title, initial) => ask(title, initial),
  onFail,
  blob: (path) => {
    const key = `${roomId}${path}`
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

/* ---------- updates: what the client sees, round by round ---------- */

type UpdateRow = {id: number; number: number; phase_id: number; status: 'draft' | 'published'; date_label: string | null; published_at: string | null}

function UpdatesSection({roomId, phaseId, onOpen, onFail}: {roomId: number; phaseId: number | null; onOpen: (id: number) => void; onFail: (e: unknown) => void}) {
  const [list, setList] = useState<UpdateRow[] | null>(null)
  const [phases, setPhases] = useState<Phase[]>([])
  const [setups, setSetups] = useState<{id: string; name: string; blocks: unknown[]; hand?: unknown}[]>([])
  const [from, setFrom] = useState('room')
  useEffect(() => {
    api<UpdateRow[]>(`/rooms/${roomId}/updates`).then(setList).catch(onFail)
    ;(async () => {
      const [d, tpls] = await Promise.all([api<Full>(`/rooms/${roomId}`), api<{id: number; name: string}[]>('/templates')])
      setPhases(d.phases)
      const name = tpls.find((t) => t.id === d.room.template_id)?.name
      if (name) setSetups(await api(`/templates/${encodeURIComponent(name)}/setups`))
    })().catch(onFail)
  }, [roomId, onFail])
  const phaseName = (id: number) => phases.find((p) => p.id === id)?.name ?? ''
  return (
    <Section title="Updates" right={
      <Flex gap={2} align="center">
        {setups.length > 0 && (
          <Select fontSize={1} padding={2} aria-label="Start new update from" value={from} onChange={(e) => setFrom(e.currentTarget.value)}>
            <option value="room">The room’s order</option>
            {setups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        )}
        <Button fontSize={1} padding={2} mode="ghost" text="New update" disabled={phaseId == null} onClick={async () => {
          try {
            const setup = from === 'room' ? undefined : setups.find((s) => s.id === from)
            const u = await api<UpdateRow>(`/rooms/${roomId}/updates`, {method: 'POST', json: {phaseId, ...(setup ? {blocks: setup.blocks, ...(setup.hand ? {hand: setup.hand} : {})} : {})}})
            onOpen(u.id)
          } catch (e) { onFail(e) }
        }} />
      </Flex>
    }>
      {list === null ? <Text size={1} muted>Loading…</Text> : list.length === 0 ? <Text size={1} muted>No updates yet. A new one starts as a draft in the selected phase; clients see it when you publish.</Text> : (
        <Stack gap={2}>
          {list.map((u) => (
            <Flex key={u.id} align="center" gap={3}>
              <Text size={1} weight="semibold" style={{width: 80}}>Update {u.number}</Text>
              <Text size={1} muted style={{width: 160}}>{phaseName(u.phase_id)}</Text>
              <Text size={1} muted>{u.status === 'draft' ? 'draft' : `published ${u.date_label ?? day(u.published_at)}`}</Text>
              <Box flex={1} />
              <Button fontSize={1} padding={1} mode="ghost" text="Open" aria-label={`Open update ${u.number}`} onClick={() => onOpen(u.id)} />
            </Flex>
          ))}
        </Stack>
      )}
    </Section>
  )
}

function AddPerson({onAdd}: {onAdd: (name: string, email: string) => void}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  if (!open) return <Button fontSize={1} padding={2} mode="ghost" text="Add person" onClick={() => setOpen(true)} />
  return (
    <Flex gap={1} align="center">
      <TextInput fontSize={1} padding={2} placeholder="Name" value={name} onChange={(e) => setName(e.currentTarget.value)} />
      <TextInput fontSize={1} padding={2} placeholder="Email (optional)" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
      <Button fontSize={1} padding={2} text="Add" disabled={!name.trim()} onClick={() => { onAdd(name.trim(), email.trim()); setOpen(false); setName(''); setEmail('') }} />
      <Button fontSize={1} padding={2} mode="bleed" text="Cancel" onClick={() => setOpen(false)} />
    </Flex>
  )
}

type Run = (label: string, fn: () => Promise<unknown>, refreshList?: boolean) => Promise<void>

function PhasesPane({phases, selected, onSelect, run, roomId, roomStatus}: {phases: Phase[]; selected: number | null; onSelect: (id: number) => void; run: Run; roomId: number; roomStatus: string}) {
  const sel = phases.find((p) => p.id === selected)
  const cur = phases.find((p) => p.status === 'current')
  return (
    <Card borderRight>
      <Box paddingX={3} paddingY={2}><Label size={1} muted>Phases</Label></Box>
      {phases.map((p) => (
        <Card key={p.id} as="button" paddingX={3} paddingY={2} borderTop selected={p.id === selected} onClick={() => onSelect(p.id)} style={{width: '100%', textAlign: 'left'}}>
          <Flex justify="space-between" gap={2}>
            <Text size={1} weight={p.status === 'current' ? 'semibold' : 'regular'} muted={p.status === 'done'}>{p.name}</Text>
            <Text size={0} muted>{p.status === 'current' ? 'current' : p.status === 'done' ? 'done' : ''}</Text>
          </Flex>
        </Card>
      ))}
      <Stack gap={2} padding={3}>
        {sel && sel.status !== 'current' && roomStatus === 'active' && (
          <>
            <Button fontSize={1} padding={2} tone="primary" text={`Make “${sel.name}” current`} onClick={() => run('Moving on', () => api(`/rooms/${roomId}/phases/${sel.id}/current`, {method: 'POST', json: {}}))} />
            <Text size={0} muted>{sel.status === 'upcoming' ? 'Clients can’t see this phase, or anything in it, until you do.' : 'Moves the room back to this phase.'}</Text>
          </>
        )}
        {sel && sel.id === cur?.id && <Text size={0} muted>Clients see this phase now.</Text>}
        {roomStatus === 'pitch' && <Text size={0} muted>Pitch room: phases stay hidden until you start the job.</Text>}
        {sel && (
          <Button fontSize={1} padding={2} mode="bleed" text="Rename phase" onClick={async () => {
            const name = (await ask('Phase name', sel.name))?.trim()
            if (name && name !== sel.name) run('Renaming', () => api(`/phases/${sel.id}`, {method: 'PATCH', json: {name}}))
          }} />
        )}
        <Button fontSize={1} padding={2} mode="bleed" text="Add phase at the end" onClick={async () => {
          const name = (await ask('New phase name'))?.trim()
          if (name) run('Adding', () => api(`/rooms/${roomId}/phases`, {method: 'POST', json: {name}}))
        }} />
      </Stack>
    </Card>
  )
}

function ItemsPane({roomId, phase, items, run, onFail}: {roomId: number; phase: Phase | null; items: Item[]; run: Run; onFail: (e: unknown) => void}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const finalInput = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState('')
  const [over, setOver] = useState(false)
  const [disclaimer, setDisclaimer] = useState(DEFAULT_DISCLAIMER)
  useEffect(() => void api<{value: string | null}>('/settings/disclaimer').then((r) => r.value && setDisclaimer(r.value)).catch(() => {}), [])

  if (!phase) return <Card borderRight padding={3}><Text size={1} muted>No phases.</Text></Card>

  const upload = async (files: File[], kind: 'sketch' | 'file', opts: {updateId?: number} = {}) => {
    if (!files.length) return
    await run('Uploading', async () => {
      // One at a time, in the order given: numbers follow the order of upload.
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        setProgress(`${i + 1} of ${files.length}: ${f.name}`)
        const form = new FormData()
        form.set('phaseId', String(phase.id))
        form.set('kind', kind)
        form.set('original', f)
        if (opts.updateId != null) form.set('updateId', String(opts.updateId))
        if (kind === 'sketch') {
          const c = await makeClientVersion(f, {disclaimer})
          form.set('client', c.file)
          form.set('width', String(c.width))
          form.set('height', String(c.height))
        } else form.set('caption', f.name)
        await api(`/rooms/${roomId}/items`, {method: 'POST', body: form})
      }
    })
    setProgress('')
  }
  const sorted = (fl: FileList | null) => [...(fl ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}))

  const addLink = async (kind: 'loom' | 'portfolio' | 'text') => {
    const question = kind === 'loom' ? 'Paste the Loom share link' : kind === 'portfolio' ? 'Link (e.g. a project on the site)' : 'Text to show (numbered like an item)'
    const v = (await ask(question))?.trim()
    if (!v) return
    const form = new FormData()
    form.set('phaseId', String(phase.id))
    form.set('kind', kind)
    if (kind === 'text') form.set('caption', v)
    else form.set('url', v)
    if (kind === 'loom' && !/loom\.com\/(share|embed)\//.test(v)) return onFail(new Error('That doesn’t look like a Loom share link.'))
    run('Adding', () => api(`/rooms/${roomId}/items`, {method: 'POST', body: form}))
  }

  return (
    <Card borderRight
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); upload(sorted(e.dataTransfer.files).filter((f) => f.type.startsWith('image/')), 'sketch') }}
      tone={over ? 'primary' : 'default'}>
      <Flex paddingX={3} paddingY={2} justify="space-between" align="center" gap={2} wrap="wrap">
        <Label size={1} muted>{phase.name} · {items.filter((i) => i.kind === 'sketch' || i.kind === 'image').length} sketches</Label>
        <Flex gap={1} wrap="wrap">
          <Button fontSize={1} padding={2} mode="ghost" text="Loom" onClick={() => addLink('loom')} />
          <Button fontSize={1} padding={2} mode="ghost" text="Text" onClick={() => addLink('text')} />
          <Button fontSize={1} padding={2} mode="ghost" text="Link" onClick={() => addLink('portfolio')} />
          <Button fontSize={1} padding={2} mode="ghost" text="Final files" onClick={() => finalInput.current?.click()} />
        </Flex>
      </Flex>
      <Box paddingX={3}>
        <Card as="button" border padding={3} onClick={() => fileInput.current?.click()} style={{width: '100%', borderStyle: 'dashed'}}>
          <Text size={1} muted align="center">
            {progress || 'Drop sketches here or click to choose. Numbered in filename order, then downsized and watermarked for the client; your originals stay private.'}
          </Text>
        </Card>
        <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => { upload(sorted(e.currentTarget.files), 'sketch'); e.currentTarget.value = '' }} />
        <input ref={finalInput} type="file" multiple hidden onChange={(e) => { upload(sorted(e.currentTarget.files), 'file'); e.currentTarget.value = '' }} />
      </Box>
      <Stack gap={1} padding={3}>
        {items.length === 0 && <Text size={1} muted>Nothing in this phase yet.</Text>}
        {items.map((i) => (
          <Flex key={i.id} align="center" gap={3} paddingY={1}>
            <Box style={{width: 34}}><Text size={2} weight="semibold" style={{color: '#002885'}}>{i.number}</Text></Box>
            <Text size={1} muted style={{width: 54}}>{i.kind === 'portfolio' ? 'link' : i.kind}</Text>
            <Box flex={1} style={{minWidth: 0}}><Text size={1} textOverflow="ellipsis">{i.caption || i.url || ''}</Text></Box>
            {(i.kind === 'sketch' || i.kind === 'image' || i.kind === 'file') && (
              <Button fontSize={1} padding={1} mode="bleed" text="Original" onClick={async () => {
                try {
                  const r = await fetch(`${API}/items/${i.id}/original`, {credentials: 'include'})
                  if (!r.ok) throw new Error('Couldn’t fetch the original.')
                  const blob = await r.blob()
                  showFile(`Original of ${i.number}`, URL.createObjectURL(blob), blob.type, i.caption || `item-${i.number}`)
                } catch (e) { onFail(e) }
              }} />
            )}
            <Button fontSize={1} padding={1} mode="bleed" tone="critical" text="Remove"
              onClick={async () => (await sure(`Remove ${i.number}? Its number is retired, never reused.`, 'Remove')) && run('Removing', () => api(`/items/${i.id}`, {method: 'DELETE'}))} />
          </Flex>
        ))}
      </Stack>
    </Card>
  )
}

function NotesPane({roomId, phaseId, notes, personName, run}: {roomId: number; phaseId: number | null; notes: Note[]; personName: (id: number | null) => string; run: Run}) {
  const [source, setSource] = useState<'text' | 'email' | 'call'>('text')
  const [kind, setKind] = useState<'note' | 'decision'>('note')
  const [body, setBody] = useState('')
  const latest = [...notes].reverse()
  return (
    <Box>
      <Box paddingX={3} paddingY={2}><Label size={1} muted>Notes · {notes.length}</Label></Box>
      <Card borderTop padding={3}>
        <Stack gap={2}>
          <Text size={1} weight="medium">Log what they said, or a decision</Text>
          <Flex gap={1} wrap="wrap">
            {(['text', 'email', 'call'] as const).map((s) => <Button key={s} fontSize={1} padding={2} mode={source === s ? 'default' : 'ghost'} text={s[0].toUpperCase() + s.slice(1)} onClick={() => setSource(s)} />)}
            <Box style={{width: 8}} />
            {(['note', 'decision'] as const).map((k) => <Button key={k} fontSize={1} padding={2} mode={kind === k ? 'default' : 'ghost'} text={KIND[k]} onClick={() => setKind(k)} />)}
          </Flex>
          <TextArea rows={3} value={body} onChange={(e) => setBody(e.currentTarget.value)} placeholder={kind === 'decision' ? 'Write the decision up; the client can confirm it in the room.' : 'Paste their feedback. #numbers link to items.'} />
          <Flex><Button fontSize={1} padding={2} text="Add to ledger" disabled={!body.trim()} onClick={() => {
            const b = body.trim()
            run('Adding', async () => {
              await api(`/rooms/${roomId}/notes`, {method: 'POST', json: {kind, source, body: b, phaseId: phaseId ?? undefined, itemNumbers: numbersIn(b)}})
              setBody('')
            })
          }} /></Flex>
        </Stack>
      </Card>
      {latest.map((n) => (
        <Card key={n.id} borderTop padding={3} tone={n.supersededBy ? 'transparent' : 'default'}>
          <Stack gap={2}>
            <Text size={0} weight="semibold" style={{color: '#002885', textTransform: 'uppercase', letterSpacing: '.04em'}}>
              {KIND[n.kind]} · {n.status}{n.supersededBy ? ' · replaced' : ''}
            </Text>
            <Text size={1} style={{whiteSpace: 'pre-line', textDecoration: n.supersededBy ? 'line-through' : undefined}}>{n.body}</Text>
            <Text size={0} muted>
              {personName(n.author_person_id)} · {n.source === 'page' ? 'on page' : `from ${n.source}`} · {day(n.created_at)}
              {n.itemNumbers.length ? ` · ${n.itemNumbers.map((x) => '#' + x).join(' ')}` : ''}
              {n.confirmed_at ? ` · confirmed by ${personName(n.confirmed_by_person_id)} ${day(n.confirmed_at)}` : ''}
              {n.scope_note ? ` · ${n.scope_note}` : ''}
            </Text>
            {!n.supersededBy && (
              <Flex gap={1} wrap="wrap">
                {n.status !== 'confirmed' && n.kind === 'note' && (
                  <Button fontSize={1} padding={1} mode="ghost" text={n.status === 'addressed' ? 'Reopen' : 'Addressed'}
                    onClick={() => run('Saving', () => api(`/notes/${n.id}/status`, {method: 'POST', json: {status: n.status === 'addressed' ? 'open' : 'addressed'}}))} />
                )}
                {n.status !== 'confirmed' && n.kind !== 'change_request' && (
                  <Button fontSize={1} padding={1} mode="ghost" text="Outside scope…" onClick={async () => {
                    const s = (await ask('Your note on time/cost (the client sees it and can confirm)', 'Outside scope: '))?.trim()
                    if (s) run('Saving', () => api(`/notes/${n.id}/scope`, {method: 'POST', json: {scopeNote: s}}))
                  }} />
                )}
                {n.kind !== 'note' && (
                  <Button fontSize={1} padding={1} mode="ghost" text="New version…" onClick={async () => {
                    const b = (await ask('The new wording (the old one stays visible, struck through)', n.body, true))?.trim()
                    if (b && b !== n.body) run('Saving', () => api(`/notes/${n.id}/supersede`, {method: 'POST', json: {body: b, scopeNote: n.scope_note ?? undefined}}))
                  }} />
                )}
              </Flex>
            )}
          </Stack>
        </Card>
      ))}
    </Box>
  )
}

/* Pitch rooms: tick the portfolio projects to show. */
function PitchPicker({value, onSave}: {value: string | null; onSave: (ids: string[]) => void}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [projects, setProjects] = useState<{_id: string; title: string}[]>([])
  const chosen = useMemo<string[]>(() => { try { return JSON.parse(value || '[]') } catch { return [] } }, [value])
  useEffect(() => {
    client.fetch(`*[_type == "caseStudy" && pageType == "Case Study" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))] | order(orderRank asc){_id, title}`).then(setProjects)
  }, [client])
  return (
    <Stack gap={2}>
      <Text size={1} weight="medium">Selected for them (pitch) · in the order you tick them</Text>
      <Flex gap={1} wrap="wrap">
        {projects.map((p) => {
          const on = chosen.includes(p._id)
          return <Button key={p._id} fontSize={1} padding={2} mode={on ? 'default' : 'ghost'} tone={on ? 'primary' : 'default'} text={p.title}
            onClick={() => onSave(on ? chosen.filter((x) => x !== p._id) : [...chosen, p._id])} />
        })}
      </Flex>
    </Stack>
  )
}

function ReferralsAndFeedback({roomId, onFail}: {roomId: number; onFail: (e: unknown) => void}) {
  const [refs, setRefs] = useState<any[]>([])
  const [fb, setFb] = useState<any[]>([])
  useEffect(() => {
    api(`/rooms/${roomId}/referrals`).then(setRefs).catch(onFail)
    api(`/rooms/${roomId}/feedback`).then(setFb).catch(onFail)
  }, [roomId, onFail])
  if (!refs.length && !fb.length) return null
  return (
    <Section title="Referrals and private notes">
      <Stack gap={2}>
        {refs.map((r) => <Text key={'r' + r.id} size={1}>Referral: <b>{r.name}</b> · {r.contact} · {day(r.created_at)}</Text>)}
        {fb.map((f) => <Text key={'f' + f.id} size={1} style={{whiteSpace: 'pre-line'}}>Private note ({day(f.created_at)}): {f.body}</Text>)}
      </Stack>
    </Section>
  )
}

/* ---------- settings ---------- */

function SettingsPanel({onFail}: {onFail: (e: unknown) => void}) {
  const [disclaimer, setDisclaimer] = useState<string | null>(null)
  const [templates, setTemplates] = useState<{name: string; phases_json?: string; phases?: string[]}[]>([])
  const [saved, setSaved] = useState('')
  const [review, setReview] = useState<string | null>(null)
  useEffect(() => {
    api<{value: string | null}>('/settings/review_url').then((r) => setReview(r.value ?? '')).catch(onFail)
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
