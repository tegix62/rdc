/*
  ONE SCREEN PER ROOM (one-screen spec): the room's name and its links on top,
  its updates in one strip (Update 1 · Dec 3 · Update 2 · draft · New update),
  the selected update below (the composer), and the room-wide things in a
  drawer along the bottom. A room opens on its draft, else its latest update.
*/
import {useNarrow} from './narrow'
import {useRetry} from './retry'
import {RoomHeader} from './RoomHeader'
import {ToolBar} from '../ToolBar'
import {useCallback, useEffect, useRef, useState} from 'react'
import {Box, Flex, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {Composer, type Env} from './Composer'
import {CloseRoom, DeckManage, Drawer, Field, Said, type RoomFull} from './Drawer'
import {PhoneSettings} from './PhoneSettings'
import {PhoneManage} from './PhoneManage'
import {PhoneSheet} from './PhoneSheet'
import {COPY} from './ui/copy'
import {IconButton, RButton} from '../button'
import {COLOR, FONT, NAVY} from '../look'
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

export function RoomScreen({id, env, onChanged, onBack, listOpen = false}: {id: number; env: Env; onChanged: () => void; /** the rooms list */ onBack: () => void; listOpen?: boolean}) {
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
  const [manageOpen, setManageOpen] = useState(false)
  // Manage is a panel over the room's right side: the room keeps its place
  const toggleManage = () => setManageOpen((o) => !o)
  /* how tall the room is under its bar, for the form that stands in it (FormPane), whatever bars the window has above */
  const roomSize = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const seen = new ResizeObserver(() => el.style.setProperty('--room-h', `${el.clientHeight}px`))
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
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

  const [tries, setTries] = useState(0)
  useRetry(() => { if (!full || selected == null) setTries((n) => n + 1) })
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
  }, [api, id, onFail, reload, tries])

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

  if (!full) return <><ToolBar back={{label: COPY.common.rooms, onPress: onBack}} name="" /><Box padding={4}><Text size={1} muted>Loading</Text></Box></>
  const {room} = full
  const sorted = [...ups].sort((a, b) => a.number - b.number)

  const people = (
    <Stack gap={2}>
      {newLink && (
        <div data-new-link style={{border: `1px solid ${NAVY}`, padding: 12}}>
          <Stack gap={2}>
            <Text size={1}>{newLink.name}&rsquo;s personal link. It is shown once only; copy it now and text it to them.</Text>
            <Flex gap={2}>
              <Box flex={1}><RoomsTextInput readOnly value={newLink.link} onFocus={(e) => e.currentTarget.select()} /></Box>
              <RButton small onClick={() => navigator.clipboard.writeText(newLink.link)}>Copy</RButton>
              <RButton small variant="quiet" onClick={() => setNewLink(null)}>Done</RButton>
            </Flex>
          </Stack>
        </div>
      )}
      {narrow && copied && <Text size={1}>{COPY.room.copied} {copied}</Text>}
      {full.people.length === 0 && <Text size={1} muted>No one invited yet. Add a person to get their link.</Text>}
      {full.people.map((p) => (
        <div key={p.id} data-person style={{display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 0', borderBottom: `1px solid ${COLOR.ink}`, fontFamily: FONT.body, fontSize: 14, lineHeight: '20px', color: COLOR.ink}}>
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: narrow ? 0 : 12, flexDirection: narrow ? 'column' : 'row', ...(narrow && {alignItems: 'stretch'})}}>
            <div style={{display: 'flex', flexWrap: 'wrap', columnGap: 12, overflowWrap: 'anywhere'}}>
              <b style={{textDecoration: p.revoked ? 'line-through' : undefined}}>{p.name}</b>
              {p.email && <span>{p.email}</span>}
              <span>{p.revoked ? 'revoked' : p.first_opened_at ? `opened ${day(p.first_opened_at)}` : 'hasn’t opened yet'}</span>
            </div>
            {/* the words of a button, not its edge, stand under the name */}
            {!p.revoked && <div style={{display: 'flex', flex: 'none', gap: 8, marginLeft: narrow ? -6 : 0}}>
              {narrow && <RButton small onClick={() => copyFor(p)}>Copy link</RButton>}
              <RButton small title="Replace their link; the old one stops working" onClick={() => copyFor(p, true)}>New link</RButton>
              <RButton small takesAway onClick={async () => {
                if (!(await sure(`Revoke ${p.name}'s link? It stops working at once.`, 'Revoke'))) return
                try { await api(`/people/${p.id}/revoke`, {method: 'POST', json: {}}); await reload() } catch (e) { onFail(e) }
              }}>Revoke</RButton>
            </div>}
          </div>
          {!p.revoked && <Field label={`Contract link for ${p.name}`} value={p.contract_url ?? ''} placeholder="Their own link only; nobody else sees it"
            onSave={async (v) => { try { await api(`/people/${p.id}`, {method: 'PATCH', json: {contractUrl: v.trim() || null}}); await reload() } catch (e) { onFail(e) } }} />}
          {!p.revoked && p.contract_url && (
            <div data-contract-row style={{display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontFamily: FONT.body, fontSize: 15}}>
              <span>{p.contract_signed_at ? COPY.contract.signed.replace('{date}', new Date(p.contract_signed_at).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'})) : COPY.contract.waiting}</span>
              <RButton style={{minHeight: 44}}
                onClick={async () => { try { await api(`/people/${p.id}/signed`, {method: 'POST', json: {signed: !p.contract_signed_at}}); await reload() } catch (e) { onFail(e) } }}>
                {p.contract_signed_at ? COPY.contract.undo : COPY.contract.markSigned}
              </RButton>
            </div>
          )}
        </div>
      ))}
      {/* the room's payment, beside the signatures: one for the room, whoever pays */}
      {full.payment?.link && (
        <div data-pay-row style={{display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontFamily: FONT.body, fontSize: 15}}>
          <span>{full.payment.paidAt ? COPY.contract.paid.replace('{date}', new Date(full.payment.paidAt).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'})) : COPY.contract.notPaid}</span>
          <RButton style={{minHeight: 44}}
            onClick={async () => { try { await api(`/rooms/${id}/paid`, {method: 'POST', json: {paid: !full.payment?.paidAt}}); await reload() } catch (e) { onFail(e) } }}>
            {full.payment.paidAt ? COPY.contract.undo : COPY.contract.markPaid}
          </RButton>
        </div>
      )}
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

  const deck = !!room.deck
  if (deck && narrow && screen !== 'room') {
    return (
      <PhoneSheet title={COPY.manage.title} backLabel={COPY.manage.done} onBack={() => setScreen('room')}>
        <DeckManage env={env} full={full} reload={reload} onChanged={onChanged} />
      </PhoneSheet>
    )
  }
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

  const copyHeader = () => { const act = full.people.filter((p) => !p.revoked); if (act.length === 1) copyFor(act[0]); else if (act.length > 1) { blurActive(); setScreen('people') } else setFirstPerson(true) }
  const header = <RoomHeader deck={deck} company={room.company} address={`${SITE.replace('https://', '')}/for/${room.slug}`} status={room.status} copied={copied} manageOpen={!narrow && manageOpen} onBack={() => { blurActive(); onBack() }} listOpen={listOpen}
    updates={sorted.map((u) => ({id: u.id, number: u.number, label: `Update ${u.number}, ${u.status === 'draft' ? 'draft' : u.date_label ?? 'sent'}`}))} selected={selected}
    copyLink={narrow ? <IconButton icon="link" label={COPY.room.copyLink} onPress={copyHeader} data-copy-link="" /> : <CopyLink people={full.people.filter((p) => !p.revoked)} onCopy={copyFor} onNone={() => setFirstPerson(true)} />}
    onSelect={(u) => { blurActive(); setSelected(u) }} onNewUpdate={() => { blurActive(); newUpdate() }} onOpenAsClient={openAsClient} onManage={() => { blurActive(); if (narrow) setScreen('manage'); else toggleManage() }} />

  return (
    /* on a computer the bar stays and the room scrolls under it; on a phone the whole page scrolls */
    <Flex direction="column" style={narrow ? {minHeight: '100%'} : {height: '100%', minHeight: 0}}>
      {header}
      {whoDialog}
      <div style={narrow ? {display: 'flex', flexDirection: 'column', flex: '1 0 auto'} : {position: 'relative', display: 'flex', flexDirection: 'column', flex: '1 1 0', minHeight: 0}}>
      <Flex ref={narrow ? undefined : roomSize} direction="column" data-room-scroll style={narrow ? {flex: '1 0 auto'} : {flex: '1 1 0', minHeight: 0, overflow: 'auto'}}>

      {/* on a phone the composer fills what is left of the screen, so its bottom bar sits at the foot of the screen even when the form is short */}
      <Box flex={1} style={narrow ? {display: 'flex', flexDirection: 'column'} : undefined}>
        {selected != null && <Composer key={selected} env={env} roomId={id} updateId={selected} clientState={JSON.stringify([full.room.pay_url, full.payment, full.people.map((p) => [p.contract_url, p.contract_signed_at])])} onChanged={() => { reload() }} />}
      </Box>
      </Flex>
      {!narrow && <Drawer env={env} full={full} updateId={selected} reload={reload} onChanged={onChanged} people={people} open={manageOpen} onClose={toggleManage} />}
      </div>
    </Flex>
  )
}

/** Copy link: one person → their new link; several → pick a name; nobody yet → who is it for? */
function CopyLink({people, onCopy, onNone}: {people: {id: number; name: string}[]; onCopy: (p: {id: number; name: string}) => void; onNone: () => void}) {
  if (people.length > 1) return <PopMenu icon="link" text={COPY.room.copyLink} items={people.map((p) => ({text: p.name, onClick: () => onCopy(p)}))} />
  return <IconButton icon="link" label={COPY.room.copyLink} onPress={() => (people.length ? onCopy(people[0]) : onNone())} data-copy-link="" />
}

function AddPerson({onAdd}: {onAdd: (name: string, email: string) => void}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const add = () => { if (!name.trim()) return; onAdd(name.trim(), email.trim()); setName(''); setEmail('') }
  return (
    <Flex gap={1} align="center" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); add() } }}>
      <RoomsTextInput placeholder="Name" aria-label="Name" value={name} onChange={(e) => setName(e.currentTarget.value)} />
      <RoomsTextInput placeholder="Email (optional)" aria-label="Email" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
      <RButton small disabled={!name.trim()} onClick={add}>Add person</RButton>
    </Flex>
  )
}
