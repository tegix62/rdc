/*
  ONE SCREEN PER ROOM (one-screen spec): the room's name and its links on top,
  its updates in one strip (Update 1 · Dec 3 · Update 2 · draft · New update),
  the selected update below (the composer), and the room-wide things in a
  drawer along the bottom. A room opens on its draft, else its latest update.
*/
import {useNarrow} from './narrow'
import {PhoneRoomHeader} from './PhoneRoomHeader'
import {useCallback, useEffect, useState} from 'react'
import {Box, Button, Card, Flex, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {Composer, type Env} from './Composer'
import {CloseRoom, Drawer, Field, Said, type RoomFull} from './Drawer'
import {PhoneSettings} from './PhoneSettings'
import {PhoneManage} from './PhoneManage'
import {PhoneSheet} from './PhoneSheet'
import {COPY} from './ui/copy'
import {RButton} from './ui/RButton'
import {FONT} from './ui/tokens'
import {LinkDialog} from './LinkDialog'
import {PopMenu} from './PopMenu'

type UpdateRow = {id: number; number: number; status: 'draft' | 'published'; date_label: string | null}
const SITE = 'https://rumeaudesign.co'
const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '')

/** A focused field commits on blur; blur it now, before something replaces the form (a tap on a button does not always blur it on iOS). */
const blurActive = () => (document.activeElement as HTMLElement | null)?.blur?.()

/** The draft with the highest number, else the sent update with the highest number. */
export const landing = (ups: UpdateRow[]) => {
  const by = [...ups].sort((a, b) => b.number - a.number)
  return (by.find((u) => u.status === 'draft') ?? by[0])?.id ?? null
}

export function RoomScreen({id, env, onChanged}: {id: number; env: Env; onChanged: () => void}) {
  const {api, sure, onFail} = env
  const narrow = useNarrow()
  const [full, setFull] = useState<RoomFull | null>(null)
  const [ups, setUps] = useState<UpdateRow[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [newLink, setNewLink] = useState<{name: string; link: string} | null>(null)
  const [firstPerson, setFirstPerson] = useState(false)
  const [copied, setCopied] = useState('')
  // on a phone the room's menu opens as screens that replace the room, never as an overlay
  const [screen, setScreen] = useState<'room' | 'manage' | 'said' | 'people' | 'settings'>('room')
  // a wide window has no phone screens: back to the room, so rotating back does not bring a screen back by itself
  useEffect(() => { if (!narrow) setScreen('room') }, [narrow])

  const reload = useCallback(async () => {
    try {
      const [f, u] = await Promise.all([api<RoomFull>(`/rooms/${id}`), api<UpdateRow[]>(`/rooms/${id}/updates`)])
      setFull(f)
      setUps(u)
      return u
    } catch (e) { onFail(e); return null }
  }, [api, id, onFail])

  useEffect(() => {
    let live = true
    ;(async () => {
      const u = await reload()
      if (!live || !u) return
      let pick = landing(u)
      if (pick == null) {
        try {
          pick = (await api<UpdateRow>(`/rooms/${id}/updates`, {method: 'POST', json: {}})).id
          await reload()
        } catch (e) { onFail(e) }
      }
      if (live) setSelected(pick)
    })()
    return () => { live = false }
  }, [api, id, onFail, reload])

  const newUpdate = async () => {
    try {
      const u = await api<UpdateRow>(`/rooms/${id}/updates`, {method: 'POST', json: {}})
      await reload()
      setSelected(u.id)
    } catch (e) { onFail(e) }
  }
  const openAsClient = async () => {
    const w = window.open('', '_blank') // opened first so the browser lets the tab through
    try {
      const r = await api<{link: string}>(`/rooms/${id}/preview-link`, {method: 'POST', json: {}})
      if (w) w.location.href = r.link
      else window.location.href = r.link
    } catch (e) { w?.close(); onFail(e) }
  }

  /** A person's link, copied. With a link secret it is the same link every time; without one a copy is a new link and asks first. */
  const copyFor = async (p: {id: number; name: string}, fresh = false) => {
    const copy = async (f: boolean) => {
      const r = await api<{link: string}>(`/people/${p.id}/relink`, {method: 'POST', json: f ? {fresh: true} : {}})
      await navigator.clipboard.writeText(r.link)
      setCopied(p.name)
      setTimeout(() => setCopied(''), 4000)
    }
    try {
      if (fresh && !(await sure(`Make a new link for ${p.name}? Their old link stops working.`, 'Make a new link'))) return
      await copy(fresh)
    } catch (e: any) {
      if (!e?.needsFresh) return onFail(e)
      try {
        if (await sure(`Make a new link for ${p.name}? Their old link stops working.`, 'Make a new link')) await copy(true)
      } catch (e2) { onFail(e2) }
    }
  }

  if (!full) return <Box padding={4}><Text size={1} muted>Loading…</Text></Box>
  const {room} = full
  const sorted = [...ups].sort((a, b) => a.number - b.number)

  const people = (
    <Stack gap={2}>
      {newLink && (
        <Card tone="positive" padding={3} border>
          <Stack gap={2}>
            <Text size={1}>{newLink.name}&rsquo;s personal link. It is shown once only; copy it now and text it to them.</Text>
            <Flex gap={2}>
              <Box flex={1}><RoomsTextInput readOnly value={newLink.link} onFocus={(e) => e.currentTarget.select()} /></Box>
              <Button text="Copy" onClick={() => navigator.clipboard.writeText(newLink.link)} />
              <Button mode="bleed" text="Done" onClick={() => setNewLink(null)} />
            </Flex>
          </Stack>
        </Card>
      )}
      {narrow && copied && <Text size={1}>{COPY.room.copied} {copied}</Text>}
      {full.people.length === 0 && <Text size={1} muted>No one invited yet. Add a person to get their link.</Text>}
      {full.people.map((p) => (
        <Flex key={p.id} align="center" gap={3}>
          <Text size={1} weight="medium" style={{textDecoration: p.revoked ? 'line-through' : undefined}}>{p.name}</Text>
          <Text size={1} muted>{p.email || ''}</Text>
          <Text size={1} muted>{p.revoked ? 'revoked' : p.first_opened_at ? `opened ${day(p.first_opened_at)}` : 'hasn’t opened yet'}</Text>
          <Box flex={1} />
          {narrow && !p.revoked && <Button fontSize={1} padding={1} mode="bleed" text="Copy link" onClick={() => copyFor(p)} />}
          {!p.revoked && <Button fontSize={1} padding={1} mode="bleed" text="New link" title="Replace their link; the old one stops working" onClick={() => copyFor(p, true)} />}
          {!p.revoked && <Button fontSize={1} padding={1} mode="bleed" text="Revoke" onClick={async () => {
            if (!(await sure(`Revoke ${p.name}'s link? It stops working at once.`, 'Revoke'))) return
            try { await api(`/people/${p.id}/revoke`, {method: 'POST', json: {}}); await reload() } catch (e) { onFail(e) }
          }} />}
        </Flex>
      ))}
      {full.people.filter((p) => !p.revoked).map((p) => (
        <Stack key={'c' + p.id} gap={2}>
          <Field label={`Contract link for ${p.name}`} value={p.contract_url ?? ''} placeholder="Their own link only; nobody else sees it"
            onSave={async (v) => { try { await api(`/people/${p.id}`, {method: 'PATCH', json: {contractUrl: v.trim() || null}}); await reload() } catch (e) { onFail(e) } }} />
          {p.contract_url && (
            <div data-contract-row style={{display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontFamily: FONT.body, fontSize: 15}}>
              <span>{p.contract_signed_at ? COPY.contract.signed.replace('{date}', new Date(p.contract_signed_at).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'})) : COPY.contract.waiting}</span>
              <RButton variant={p.contract_signed_at ? 'quiet' : 'secondary'} style={{minHeight: 44}}
                onClick={async () => { try { await api(`/people/${p.id}/signed`, {method: 'POST', json: {signed: !p.contract_signed_at}}); await reload() } catch (e) { onFail(e) } }}>
                {p.contract_signed_at ? COPY.contract.undo : COPY.contract.markSigned}
              </RButton>
            </div>
          )}
        </Stack>
      ))}
      <AddPerson onAdd={async (name, email) => {
        try {
          const r = await api<{link: string}>(`/rooms/${id}/people`, {method: 'POST', json: {name, email: email || undefined}})
          setNewLink({name, link: r.link})
          await reload()
        } catch (e) { onFail(e) }
      }} />
    </Stack>
  )

  const whoDialog = firstPerson && (
    <LinkDialog title="Who is this for?" hint="Their own link to the room." action="Make their link" onClose={() => setFirstPerson(false)}
            onSubmit={async (name, email) => {
              try {
                const r = await api<{link: string}>(`/rooms/${id}/people`, {method: 'POST', json: {name, email: email || undefined}})
                await reload()
                return {name, link: r.link}
              } catch (e) { onFail(e); return null }
            }} />
  )

  if (narrow && screen !== 'room') {
    const activeCount = full.people.filter((p) => !p.revoked).length
    const noteCount = full.notes.filter((n) => !n.is_question && !n.supersededBy).length
    const toManage = () => setScreen('manage')
    if (screen === 'manage') {
      return <PhoneManage noteCount={noteCount} peopleCount={activeCount} onOpen={setScreen} onDone={() => setScreen('room')}
        closeRoom={<CloseRoom env={env} full={full} reload={reload} onChanged={onChanged} />} />
    }
    return (
      <PhoneSheet title={screen === 'said' ? COPY.manage.said : screen === 'people' ? COPY.manage.people : COPY.manage.settings} backLabel={COPY.manage.title} onBack={toManage}>
        {screen === 'said' && <Said env={env} full={full} updateId={selected} reload={reload} />}
        {screen === 'people' && people}
        {screen === 'settings' && <PhoneSettings env={env} full={full} reload={reload} onChanged={onChanged} />}
      </PhoneSheet>
    )
  }

  return (
    <Flex direction="column" style={{minHeight: '100%'}}>
      {narrow && (
        <>
          <PhoneRoomHeader company={room.company} status={room.status} copied={copied}
            updates={sorted.map((u) => ({id: u.id, number: u.number, label: `Update ${u.number}, ${u.status === 'draft' ? 'draft' : u.date_label ?? 'sent'}`}))} selected={selected}
            onSelect={(id) => { blurActive(); setSelected(id) }} onNewUpdate={() => { blurActive(); newUpdate() }} onOpenAsClient={openAsClient} onManage={() => { blurActive(); setScreen('manage') }}
            onCopyLink={() => { const act = full.people.filter((p) => !p.revoked); if (act.length === 1) copyFor(act[0]); else if (act.length > 1) { blurActive(); setScreen('people') } else setFirstPerson(true) }} />
          {whoDialog}
        </>
      )}
      {!narrow && <Flex data-room-header align="center" gap={3} paddingX={3} paddingY={2} wrap="wrap" style={{borderBottom: '1px solid #1a1a1a'}}>
        <Text size={2} weight="semibold">{room.company}</Text>
        {/* a link that opens the room the way a client sees it (a fresh personal link); the bare address alone would not let anyone in */}
        <Text size={1}>
          <a data-room-address href={`${SITE}/for/${room.slug}`} target="_blank" rel="noopener" title="Opens the room the way a client sees it"
            style={{color: 'inherit', textDecoration: 'underline'}} onClick={(e) => { e.preventDefault(); openAsClient() }}>
            {SITE.replace('https://', '')}/for/{room.slug}
          </a>
        </Text>
        <CopyLink people={full.people.filter((p) => !p.revoked)} onCopy={copyFor} onNone={() => setFirstPerson(true)} />
        {(room.status === 'closed' || room.status === 'off') && <Text size={1} weight="semibold" style={{color: '#b3261e'}}>{room.status === 'off' ? 'Turned off' : 'Closed'}</Text>}
        <Box flex={1} />
        {copied && <Text size={1} muted>Copied {copied}&rsquo;s link</Text>}
        <Button fontSize={1} padding={2} mode="ghost" text="Open as client" title="Opens the room the way a client sees it, in a new tab. It never emails you." onClick={openAsClient} />
        {whoDialog}
      </Flex>}

      {!narrow && <Drawer env={env} full={full} updateId={selected} reload={reload} onChanged={onChanged} people={people} lead={<>
        {sorted.map((u) => {
          const on = u.id === selected
          return (
            <button key={u.id} type="button" aria-label={`Open update ${u.number}`} aria-current={on ? 'page' : undefined} onClick={() => setSelected(u.id)}
              style={{all: 'unset', cursor: 'pointer', padding: '6px 12px', font: '500 13px system-ui, sans-serif', borderRight: '1px solid #1a1a1a',
                background: on ? '#1a1a1a' : '#fff', color: on ? '#fff' : '#1a1a1a'}}>
              Update {u.number} · {u.status === 'draft' ? 'draft' : u.date_label ?? 'sent'}
            </button>
          )
        })}
        <button type="button" onClick={newUpdate} style={{all: 'unset', cursor: 'pointer', padding: '6px 12px', font: '500 13px system-ui, sans-serif', color: '#002885'}}>
          New update
        </button>
      </>} />}

      {/* on a phone the composer fills what is left of the screen, so its bottom bar sits at the foot of the screen even when the form is short */}
      <Box flex={1} style={narrow ? {display: 'flex', flexDirection: 'column'} : undefined}>
        {selected != null && <Composer key={selected} env={env} roomId={id} updateId={selected} onChanged={() => { reload() }} />}
      </Box>

    </Flex>
  )
}

/** Copy link: one person → their new link; several → pick a name; nobody yet → who is it for? */
function CopyLink({people, onCopy, onNone}: {people: {id: number; name: string}[]; onCopy: (p: {id: number; name: string}) => void; onNone: () => void}) {
  if (people.length > 1) return <PopMenu text="Copy link ▾" items={people.map((p) => ({text: p.name, onClick: () => onCopy(p)}))} />
  return <Button fontSize={1} padding={2} mode="ghost" text="Copy link" onClick={() => (people.length ? onCopy(people[0]) : onNone())} />
}

function AddPerson({onAdd}: {onAdd: (name: string, email: string) => void}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  return (
    <Flex gap={1} align="center">
      <RoomsTextInput fontSize={1} padding={2} placeholder="Name" aria-label="Name" value={name} onChange={(e) => setName(e.currentTarget.value)} />
      <RoomsTextInput fontSize={1} padding={2} placeholder="Email (optional)" aria-label="Email" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
      <Button fontSize={1} padding={2} text="Add person" disabled={!name.trim()} onClick={() => { onAdd(name.trim(), email.trim()); setName(''); setEmail('') }} />
    </Flex>
  )
}
