/*
  The room's drawer (one-screen spec): the things that are about the room,
  not one update, as one row of headers along the bottom. One opens at a time,
  upward, over the page. People · What they said · Room details · Words and
  look · Close / turn off.
*/
import {useCallback, useEffect, useState, type ReactNode} from 'react'
import {Box, Button, Card, Checkbox, Flex, Stack, Text, TextArea, TextInput} from '@sanity/ui'
import type {Env} from './Composer'
import {WordsPanel} from './WordsPanel'
import {PasteScope} from './PasteScope'
import {parseLooseDate} from '../../../src/lib/rooms/looseDate'

type Person = {id: number; name: string; email: string | null; revoked: number; first_opened_at: string | null; contract_url?: string | null}
type Phase = {id: number; name: string; status: string; plan_from_week?: number | null; plan_to_week?: number | null; plan_note?: string | null}
type Note = {id: number; kind: string; source: string; body: string; created_at: string; is_question?: number; supersededBy?: number | null; author_person_id?: number | null}
export type RoomFull = {room: Record<string, any> & {id: number; slug: string; company: string; status: string}; people: Person[]; phases: Phase[]; notes: Note[]}

const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '')
const SOURCES = [['text', 'Text'], ['email', 'Email'], ['call', 'Call or in person']] as const
const SOURCE_NAME: Record<string, string> = {text: 'Text', email: 'Email', call: 'Call or in person', page: 'In the room'}

const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const nice = (iso: string) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '')

/** A date typed any way ("dec 21", "3/2/26", "tomorrow") or picked on a calendar; saved as YYYY-MM-DD, shown readably. */
export function DateField({label, value, onSave, placeholder}: {label: string; value: string; onSave: (iso: string) => void; placeholder?: string}) {
  const [v, setV] = useState(nice(value))
  const [bad, setBad] = useState(false)
  useEffect(() => { setV(nice(value)); setBad(false) }, [value])
  const commit = (text: string) => {
    const iso = parseLooseDate(text, todayIso())
    if (iso === null) return setBad(true)
    setBad(false)
    setV(nice(iso))
    if (iso !== value) onSave(iso)
  }
  return (
    <Stack gap={2}>
      <Text size={1} weight="medium">{label}</Text>
      <Flex gap={2} align="center">
        <Box flex={1}><TextInput fontSize={1} aria-label={label} value={v} placeholder={placeholder ?? 'Type a date any way, or pick one'} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => commit(v)} onKeyDown={(e) => e.key === 'Enter' && commit(v)} /></Box>
        <input type="date" aria-label={`${label}: calendar`} value={value} onChange={(e) => commit(e.currentTarget.value)} style={{width: 34, height: 32, border: '1px solid #1a1a1a', padding: 0, background: '#fff'}} />
      </Flex>
      {bad && <Text size={1} style={{color: '#b3261e'}}>That doesn’t read as a date. Try “Dec 21”, “12/21/2026” or “tomorrow”.</Text>}
    </Stack>
  )
}

export function Field({label, value, onSave, multiline, placeholder}: {label: string; value: string; onSave: (v: string) => void; multiline?: boolean; placeholder?: string}) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <Stack gap={2}>
      <Text size={1} weight="medium">{label}</Text>
      {multiline ? (
        <TextArea fontSize={1} rows={3} aria-label={label} value={v} placeholder={placeholder} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => v !== value && onSave(v)} />
      ) : (
        <TextInput fontSize={1} aria-label={label} value={v} placeholder={placeholder} onChange={(e) => setV(e.currentTarget.value)} onBlur={() => v !== value && onSave(v)} />
      )}
    </Stack>
  )
}

type Tab = 'people' | 'said' | 'details' | 'words' | 'close'
const TABS: [Tab, string][] = [['people', 'People'], ['said', 'What they said'], ['details', 'Room details'], ['words', 'Words and look'], ['close', 'Close / turn off']]

export function Drawer({env, full, updateId, reload, onChanged, people}: {
  env: Env; full: RoomFull; updateId: number | null; reload: () => Promise<unknown>; onChanged: () => void
  /** the People panel, given by the room screen (it shares the new-link card with the header) */
  people: ReactNode
}) {
  const [tab, setTab] = useState<Tab | null>(null)
  const [open, setOpen] = useState(false)
  return (
    <div data-drawer style={{position: 'sticky', bottom: 0, zIndex: 20, background: '#fff', borderTop: '1px solid #1a1a1a'}}>
      {tab && (
        <Box padding={3} style={{maxHeight: '60vh', overflow: 'auto', borderBottom: '1px solid #1a1a1a'}}>
          {tab === 'people' && people}
          {tab === 'said' && <Said env={env} full={full} updateId={updateId} reload={reload} />}
          {tab === 'details' && <Details env={env} full={full} reload={reload} onChanged={onChanged} />}
          {tab === 'words' && <WordsPanel env={env} roomId={full.room.id} onChanged={reload} noStages />}
          {tab === 'close' && <CloseRoom env={env} full={full} reload={reload} onChanged={onChanged} />}
        </Box>
      )}
      <Flex>
        <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); if (open) setTab(null) }}
          style={{all: 'unset', cursor: 'pointer', padding: '8px 12px', font: '600 13px system-ui, sans-serif', borderRight: '1px solid #1a1a1a', background: open ? '#fff' : '#1a1a1a', color: open ? '#1a1a1a' : '#fff'}}>
          Room settings {open ? '▾' : '▴'}
        </button>
        {open && TABS.map(([k, name]) => (
          <button key={k} type="button" aria-expanded={tab === k} onClick={() => setTab(tab === k ? null : k)}
            style={{all: 'unset', cursor: 'pointer', padding: '8px 12px', font: '500 13px system-ui, sans-serif', borderRight: '1px solid #1a1a1a',
              background: tab === k ? '#1a1a1a' : '#fff', color: tab === k ? '#fff' : '#1a1a1a'}}>
            {name} {tab === k ? '▾' : '▴'}
          </button>
        ))}
      </Flex>
    </div>
  )
}

/** What a client said by text, email or on a call: one box, where it came from, Save. */
function Said({env, full, updateId, reload}: {env: Env; full: RoomFull; updateId: number | null; reload: () => Promise<unknown>}) {
  const [body, setBody] = useState('')
  const [source, setSource] = useState<'text' | 'email' | 'call'>('text')
  const [decision, setDecision] = useState(false)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!body.trim()) return
    setBusy(true)
    try {
      await env.api(`/rooms/${full.room.id}/notes`, {method: 'POST', json: {kind: decision ? 'decision' : 'note', source, body: body.trim(), ...(updateId ? {updateId} : {})}})
      setBody('')
      setDecision(false)
      await reload()
    } catch (e) { env.onFail(e) } finally { setBusy(false) }
  }
  const list = full.notes.filter((n) => !n.is_question && !n.supersededBy).slice().reverse()
  return (
    <Stack gap={3}>
      <TextArea fontSize={1} rows={3} aria-label="What they said" placeholder="What they said, in their words" value={body} onChange={(e) => setBody(e.currentTarget.value)} />
      <Flex gap={3} align="center" wrap="wrap">
        <Flex gap={2} role="radiogroup" aria-label="Where it came from">
          {SOURCES.map(([v, name]) => (
            <label key={v} style={{display: 'flex', gap: 4, alignItems: 'center', cursor: 'pointer'}}>
              <input type="radio" name="said-source" aria-label={name} checked={source === v} onChange={() => setSource(v)} />
              <Text size={1}>{name}</Text>
            </label>
          ))}
        </Flex>
        <Flex as="label" gap={2} align="center">
          <Checkbox checked={decision} onChange={(e) => setDecision(e.currentTarget.checked)} />
          <Text size={1}>This is a decision</Text>
        </Flex>
        <Box flex={1} />
        <Button fontSize={1} padding={2} tone="primary" text="Save" disabled={busy || !body.trim()} onClick={save} />
      </Flex>
      {list.length === 0 && <Text size={1} muted>Nothing logged yet.</Text>}
      <Stack gap={2}>
        {list.map((n) => (
          <Flex key={n.id} gap={2} style={{borderTop: '1px solid #e5e5e5', paddingTop: 6}}>
            <Text size={0} muted style={{width: 110, flex: 'none'}}>{SOURCE_NAME[n.source] ?? n.source} · {day(n.created_at)}{n.kind === 'decision' ? ' · decision' : ''}</Text>
            <Text size={1} style={{whiteSpace: 'pre-line'}}>{n.body}</Text>
          </Flex>
        ))}
      </Stack>
      <Referrals env={env} roomId={full.room.id} />
    </Stack>
  )
}

function Referrals({env, roomId}: {env: Env; roomId: number}) {
  const [refs, setRefs] = useState<any[]>([])
  const [fb, setFb] = useState<any[]>([])
  useEffect(() => {
    env.api(`/rooms/${roomId}/referrals`).then(setRefs).catch(env.onFail)
    env.api(`/rooms/${roomId}/feedback`).then(setFb).catch(env.onFail)
  }, [env, roomId])
  if (!refs.length && !fb.length) return null
  return (
    <Stack gap={2}>
      <Text size={1} weight="semibold">Referrals and private notes</Text>
      {refs.map((r) => <Text key={'r' + r.id} size={1}>Referral: <b>{r.name}</b> · {r.contact} · {day(r.created_at)}</Text>)}
      {fb.map((f) => <Text key={'f' + f.id} size={1} style={{whiteSpace: 'pre-line'}}>Private note ({day(f.created_at)}): {f.body}</Text>)}
    </Stack>
  )
}

/** A stage's planned weeks and one line on what happens. Saves when both weeks are set or both empty. */
function PlanRow({env, phase, onSave}: {env: Env; phase: Phase; onSave: (plan: {fromWeek: number | null; toWeek: number | null; note: string}) => void}) {
  const [from, setFrom] = useState(phase.plan_from_week == null ? '' : String(phase.plan_from_week))
  const [to, setTo] = useState(phase.plan_to_week == null ? '' : String(phase.plan_to_week))
  const [note, setNote] = useState(phase.plan_note ?? '')
  useEffect(() => { setFrom(phase.plan_from_week == null ? '' : String(phase.plan_from_week)); setTo(phase.plan_to_week == null ? '' : String(phase.plan_to_week)); setNote(phase.plan_note ?? '') }, [phase.plan_from_week, phase.plan_to_week, phase.plan_note])
  const save = (f: string, t: string, n: string) => {
    if ((f.trim() === '') !== (t.trim() === '')) return
    if (![f, t].every((v) => v.trim() === '' || /^\d+$/.test(v.trim()))) { env.onFail(new Error('Weeks are whole numbers, like 2 and 3.')); return }
    onSave({fromWeek: f.trim() === '' ? null : Number(f), toWeek: t.trim() === '' ? null : Number(t), note: n})
  }
  return (
    <Flex gap={2} align="center" style={{paddingLeft: 12}}>
      <Text size={0} muted>Weeks</Text>
      <div style={{width: 52}}><TextInput fontSize={1} padding={2} aria-label={`${phase.name} first week`} value={from} onChange={(e) => setFrom(e.currentTarget.value)} onBlur={() => save(from, to, note)} /></div>
      <Text size={0} muted>to</Text>
      <div style={{width: 52}}><TextInput fontSize={1} padding={2} aria-label={`${phase.name} last week`} value={to} onChange={(e) => setTo(e.currentTarget.value)} onBlur={() => save(from, to, note)} /></div>
      <Box flex={1}><TextInput fontSize={1} padding={2} aria-label={`${phase.name} what happens`} placeholder="What happens" value={note} onChange={(e) => setNote(e.currentTarget.value)} onBlur={() => save(from, to, note)} /></Box>
    </Flex>
  )
}

/** The stages of the job, in order: rename, add, move, remove. */
export function Stages({env, roomId, phases, reload}: {env: Env; roomId: number; phases: Phase[]; reload: () => Promise<unknown>}) {
  const {api, ask, sure, onFail} = env
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); await reload() } catch (e) { onFail(e) } }
  const move = (i: number, to: number) => {
    const ids = phases.map((p) => p.id)
    const [x] = ids.splice(i, 1)
    ids.splice(to, 0, x)
    return act(() => api(`/rooms/${roomId}/phases/order`, {method: 'POST', json: {ids}}))
  }
  return (
    <Stack gap={1}>
      <Text size={1} weight="medium">Stages</Text>
      <Text size={0} muted>The steps of the job, in order. A stage with updates in it stays.</Text>
      {phases.map((p, i) => (
        <Stack key={p.id} gap={1}>
        <Flex gap={2} align="center" data-stage={p.id}>
          <Text size={1} weight={p.status === 'current' ? 'semibold' : 'regular'}>{p.name}</Text>
          <Text size={0} muted>{p.status === 'current' ? 'now' : p.status === 'done' ? 'done' : ''}</Text>
          <Box flex={1} />
          <Button fontSize={1} padding={1} mode="bleed" text="↑" aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)} />
          <Button fontSize={1} padding={1} mode="bleed" text="↓" aria-label={`Move ${p.name} down`} disabled={i === phases.length - 1} onClick={() => move(i, i + 1)} />
          <Button fontSize={1} padding={1} mode="bleed" text="Rename" onClick={async () => {
            const name = (await ask('Stage name', p.name))?.trim()
            if (name && name !== p.name) act(() => api(`/phases/${p.id}`, {method: 'PATCH', json: {name}}))
          }} />
          <Button fontSize={1} padding={1} mode="bleed" tone="critical" text="Remove" onClick={async () => {
            if (await sure(`Remove the stage “${p.name}”?`, 'Remove')) act(() => api(`/phases/${p.id}`, {method: 'DELETE'}))
          }} />
        </Flex>
        <PlanRow env={env} phase={p} onSave={(plan) => act(() => api(`/phases/${p.id}`, {method: 'PATCH', json: {plan}}))} />
        </Stack>
      ))}
      <Flex><Button fontSize={1} padding={2} mode="ghost" text="Add stage" onClick={async () => {
        const name = (await ask('New stage name'))?.trim()
        if (name) act(() => api(`/rooms/${roomId}/phases`, {method: 'POST', json: {name}}))
      }} /></Flex>
    </Stack>
  )
}

function Details({env, full, reload, onChanged}: {env: Env; full: RoomFull; reload: () => Promise<unknown>; onChanged: () => void}) {
  const {room} = full
  const [reviewDefault, setReviewDefault] = useState<string | null>(null)
  useEffect(() => void env.api<{value: string | null}>('/settings/review_url').then((r) => setReviewDefault(r.value || null)).catch(() => {}), [env])
  const patch = useCallback(async (fields: Record<string, unknown>) => {
    try {
      await env.api(`/rooms/${room.id}`, {method: 'PATCH', json: fields})
      await reload()
      if ('company' in fields) onChanged()
    } catch (e) { env.onFail(e) }
  }, [env, room.id, reload, onChanged])
  const [payDefault, setPayDefault] = useState<string | null>(null)
  useEffect(() => void env.api<{value: string | null}>('/settings/pay_url').then((r) => setPayDefault(r.value || null)).catch(() => {}), [env])
  const hasLink = !!(room.review_url || reviewDefault)
  const [pasting, setPasting] = useState(false)
  return (
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16}}>
      <Stack gap={3}>
        <Field label="Company" value={room.company} onSave={(v) => v.trim() && patch({company: v.trim()})} />
        <Field label="Your note at the top" multiline value={room.intro ?? ''} onSave={(v) => patch({intro: v || null})} placeholder="Shown on an update's cover when it has no words of its own." />
        <Stages env={env} roomId={room.id} phases={full.phases} reload={reload} />
      </Stack>
      <Stack gap={3}>
        <Button fontSize={1} padding={2} mode="ghost" text="Paste scope from contract" onClick={() => setPasting(true)} />
        {pasting && <PasteScope env={env} room={room} reload={reload} onClose={() => setPasting(false)} />}
        <Field label="Scope: final deliverables" multiline value={room.scope_deliverables ?? ''} onSave={(v) => patch({scope_deliverables: v || null})} />
        <Field label="Scope: revisions included" multiline value={room.scope_revisions ?? ''} onSave={(v) => patch({scope_revisions: v || null})} />
        <Field label="Scope: process vs. final (contract wording)" multiline value={room.scope_process_line ?? ''} onSave={(v) => patch({scope_process_line: v || null})} />
      </Stack>
      <Stack gap={3}>
        <Flex gap={2} align="center" as="label">
          <Checkbox checked={!!room.ask_visible} disabled={!hasLink} onChange={(e) => patch({ask_visible: e.currentTarget.checked ? 1 : 0})} />
          <Text size={1}>Ask for a review and referrals in the room{hasLink ? '' : ' (set the review link once, in Settings)'}</Text>
        </Flex>
        <Field label="This room’s own review link (leave empty to use the one in Settings)" value={room.review_url ?? ''} onSave={(v) => patch({review_url: v || null})} placeholder={reviewDefault ?? ''} />
        <DateField label="Project starts" value={room.project_start ?? ''} onSave={(v) => patch({project_start: v || null})} placeholder="Week 1 begins on this date" />
        <Field label="This room’s own payment link (leave empty to use the one in Settings)" value={room.pay_url ?? ''} onSave={(v) => patch({pay_url: v.trim() || null})} placeholder={payDefault ?? 'Shown as a Pay button in the room'} />
        <DateField label="Room turns off on (optional)" value={(room.expires_at ?? '').slice(0, 10)} onSave={(v) => patch({expires_at: v ? new Date(v + 'T23:59:59Z').toISOString() : null})} />
      </Stack>
    </div>
  )
}

function CloseRoom({env, full, reload, onChanged}: {env: Env; full: RoomFull; reload: () => Promise<unknown>; onChanged: () => void}) {
  const {room} = full
  const set = async (status: string) => {
    try {
      await env.api(`/rooms/${room.id}/status`, {method: 'POST', json: {status}})
      await reload()
      onChanged()
    } catch (e) { env.onFail(e) }
  }
  return (
    <Card padding={1}>
      <Flex gap={2} align="center" wrap="wrap">
        <Text size={1} muted>The room is {room.status === 'active' ? 'open' : room.status}.</Text>
        {room.status === 'active' && <Button fontSize={1} padding={2} mode="ghost" text="Close room" onClick={async () => (await env.sure('Close the room? Clients keep the final files, the updates as a memento and what was agreed. Looms, the mood board and answering go.', 'Close room')) && set('closed')} />}
        {room.status === 'closed' && <Button fontSize={1} padding={2} mode="ghost" text="Reopen" onClick={() => set('active')} />}
        {room.status !== 'off' && <Button fontSize={1} padding={2} mode="ghost" tone="critical" text="Turn off" onClick={async () => (await env.sure('Turn the room off? Every link shows only “This room is closed.”', 'Turn off')) && set('off')} />}
        {room.status === 'off' && <Button fontSize={1} padding={2} mode="ghost" text="Turn back on (closed)" onClick={() => set('closed')} />}
      </Flex>
    </Card>
  )
}
