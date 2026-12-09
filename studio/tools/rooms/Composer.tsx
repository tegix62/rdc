/*
  THE COMPOSER (blocks spec §3, mockups A and B): one update, written on the
  left, drawn on the right by the client's own code. The left is the update's
  running order as a list of blocks, each opening to its content and its
  wording; the right is the live preview with Deal / Reshape / Lock.

  A draft saves as Chris leaves each field (and at once for a click, a drag or
  a switch). A published update is already in the client's room, so changes to
  it wait, shown in the preview, until "Publish changes".
*/
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {Box, Button, Card, Checkbox, Flex, Label, Select, Stack, Text, TextInput} from '@sanity/ui'
import {defaultOrder, parseBlocks, type BlockSpec, type BlockType} from '../../../src/lib/rooms/deck/blocks'
import {composeRoom} from '../../../src/lib/rooms/deck/compose'
import {previewCtx, type View} from '../../../src/lib/rooms/deck/fromView'
import {afterFor, takeOver} from '../../../src/lib/rooms/deck/hand'
import {deal, giveBackPage, isDealtKey, layoutOf, newHandKey, reshape, setHandPage, takeOverPage, toggleLock} from '../../../src/lib/rooms/deck/steer'
import type {DeckUpdate} from '../../../src/lib/rooms/deck/types'
import type {Layout} from '../../../src/lib/rooms/deckData'
import {BlockList} from './BlockList'
import {Preview, type HandEdit} from './Preview'
import {HandEditor, blockLabel} from './HandEditor'
import {BlockWording, NoteFields, Typed} from './BlockWording'
import {BLOCK_NAME, holds, isEmpty, newBlock, summary} from './blocksUi'

/** What the composer needs from the Rooms tool: its calls, its in-page questions, its way to show a room file. */
export type Env = {
  api: <T = any>(path: string, init?: RequestInit & {json?: unknown}) => Promise<T>
  sure: (title: string, ok?: string) => Promise<boolean>
  ask: (title: string, initial?: string) => Promise<string | null>
  blob: (path: string) => Promise<string>
  onFail: (e: unknown) => void
}

type Item = {id: number; phase_id: number; kind: string; number: number; caption: string | null; update_id: number | null; deleted?: number}
type NoteRow = {id: number; kind: string; body: string; phase_id: number | null; update_id: number | null; is_question?: number; status: string; supersededBy: number | null}
type Full = {room: Record<string, any>; phases: {id: number; name: string; status: string}[]; items: Item[]; notes: NoteRow[]}
type UpdateRow = Record<string, any> & {id: number; number: number; phase_id: number; status: 'draft' | 'published'}
type Setup = {id: string; name: string; blocks: BlockSpec[]; hand?: Layout['hand']}

/** What Chris can change in an update. */
type Fields = {blocks: BlockSpec[]; words: string; next: string; dateLabel: string; layout: Layout | null; setSource: 'items' | 'board'}

/** Changes to a published update, kept while Chris looks at another page of the tool. */
const KEY = (id: number) => `rooms.waiting.${id}`
const waiting = {
  get: (id: number): Partial<Fields> | undefined => {
    try { const v = localStorage.getItem(KEY(id)); return v ? JSON.parse(v) : undefined } catch { return undefined }
  },
  has: (id: number) => waiting.get(id) !== undefined,
  set: (id: number, v: Partial<Fields>) => { try { localStorage.setItem(KEY(id), JSON.stringify(v)) } catch { /* no storage: held for this visit only */ } },
  delete: (id: number) => { try { localStorage.removeItem(KEY(id)) } catch { /* nothing held */ } },
}

const toRow = (p: Partial<Fields>): Record<string, unknown> => {
  const o: Record<string, unknown> = {}
  if (p.blocks) o.blocks_json = JSON.stringify(p.blocks)
  if ('words' in p) o.words = p.words
  if ('next' in p) o.next = p.next
  if ('dateLabel' in p) o.date_label = p.dateLabel
  if ('layout' in p) o.layout_json = p.layout ? JSON.stringify(p.layout) : '{}'
  if ('setSource' in p) o.set_source = p.setSource
  return o
}

const rand = () => crypto.getRandomValues(new Uint32Array(1))[0]

export function Composer({env, roomId, updateId, onBack}: {env: Env; roomId: number; updateId: number; onBack: () => void}) {
  const {api, sure, ask, onFail} = env
  const [full, setFull] = useState<Full | null>(null)
  const [upd, setUpd] = useState<UpdateRow | null>(null)
  const [view, setView] = useState<View | null>(null)
  const [d, setD] = useState<Fields | null>(null)
  const dRef = useRef<Fields | null>(null)
  const [tpl, setTpl] = useState<string | null>(null)
  const [saved, setSaved] = useState<Record<string, string[]>>({})
  const [setups, setSetups] = useState<Setup[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [phone, setPhone] = useState(false)
  const [lines, setLines] = useState(false)
  const [picks, setPicks] = useState(0)
  const [busy, setBusy] = useState('')
  const [dirty, setDirty] = useState(false)
  const [editKey, setEditKey] = useState<string | null>(null)

  const roomUrl = `/rooms/${roomId}`
  const fields = (u: UpdateRow, room: Record<string, any>): Fields => {
    const base: Fields = {
      blocks: parseBlocks(u.blocks_json) ?? parseBlocks(room.order_json) ?? defaultOrder(room.status === 'closed' ? 'closed' : 'active'),
      words: u.words ?? '',
      next: u.next ?? '',
      dateLabel: u.date_label ?? '',
      layout: null,
      setSource: u.set_source === 'board' ? 'board' : 'items',
    }
    try {
      base.layout = u.layout_json && u.layout_json !== '{}' ? JSON.parse(u.layout_json) : null
    } catch { /* an unreadable layout deals afresh */ }
    return {...base, ...(waiting.get(u.id) ?? {})}
  }

  const loadView = useCallback(async () => setView(await api<View>(`${roomUrl}/preview?update=${updateId}`)), [api, roomUrl, updateId])
  const loadFull = useCallback(async () => setFull(await api<Full>(roomUrl)), [api, roomUrl])

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const [f, ups, tpls] = await Promise.all([api<Full>(roomUrl), api<UpdateRow[]>(`${roomUrl}/updates`), api<{id: number; name: string}[]>('/templates')])
        const u = ups.find((x) => x.id === updateId)
        if (!u) throw new Error('No such update.')
        const name = tpls.find((t) => t.id === f.room.template_id)?.name ?? null
        const [v, sg, su] = await Promise.all([
          api<View>(`${roomUrl}/preview?update=${updateId}`),
          name ? api<Record<string, string[]>>(`/templates/${encodeURIComponent(name)}/suggestions`) : Promise.resolve({}),
          name ? api<Setup[]>(`/templates/${encodeURIComponent(name)}/setups`) : Promise.resolve([]),
        ])
        if (!live) return
        const init = fields(u, f.room)
        dRef.current = init
        setFull(f); setUpd(u); setView(v); setD(init); setTpl(name); setSaved(sg); setSetups(su)
        setDirty(u.status === 'published' && waiting.has(u.id))
      } catch (e) { onFail(e) }
    })()
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateId])

  /** Change fields: a draft saves now; a published update holds the change until "Publish changes". */
  const commit = useCallback(async (patch: Partial<Fields>) => {
    if (!upd) return
    const next = {...dRef.current!, ...patch}
    dRef.current = next
    setD(next)
    if (upd.status === 'published') {
      waiting.set(upd.id, {...(waiting.get(upd.id) ?? {}), ...patch})
      setDirty(true)
      return
    }
    setBusy('Saving')
    try {
      setUpd(await api<UpdateRow>(`/updates/${upd.id}`, {method: 'PATCH', json: toRow(patch)}))
    } catch (e) { onFail(e) } finally { setBusy('') }
  }, [api, onFail, upd])

  /** A change to something outside the update's own fields (which sketches, which questions): it applies at once. */
  const direct = useCallback(async (fn: () => Promise<unknown>) => {
    if (upd?.status === 'published' && !(await sure('This update is already in the client’s room. This change shows to them at once. Go ahead?', 'Change it now'))) return
    setBusy('Saving')
    try {
      await fn()
      await Promise.all([loadFull(), loadView(), api<UpdateRow[]>(`${roomUrl}/updates`).then((l) => setUpd(l.find((x) => x.id === updateId) ?? null))])
    } catch (e) { onFail(e) } finally { setBusy('') }
  }, [api, loadFull, loadView, onFail, roomUrl, sure, upd, updateId])

  const deckDraft = useMemo(() => {
    if (!d || !upd) return null
    return {
      number: upd.number,
      dateLabel: d.dateLabel.trim() || null,
      words: d.words.split(/\n\s*\n/).map((w) => w.trim()).filter(Boolean),
      next: d.next.trim() || null,
      blocks: d.blocks,
      layout: d.layout,
      setSource: d.setSource,
    } as {number: number} & Partial<DeckUpdate>
  }, [d, upd])

  const ctx = useMemo(() => (view && deckDraft ? previewCtx(view, {draft: deckDraft, picks: picks || undefined, base: `/for/${full?.room.slug ?? ''}`}) : null), [view, deckDraft, picks, full])
  const pages = useMemo(() => (ctx && upd ? composeRoom(ctx.room, ctx.updates).filter((p) => p.update === upd.number) : []), [ctx, upd])
  const me = ctx?.updates.find((u) => u.number === upd?.number) ?? null

  if (!full || !upd || !d || !view || !ctx || !me) return <Box padding={4}><Text size={1} muted>Loading…</Text></Box>

  const blocks = d.blocks
  const setBlocks = (next: BlockSpec[]) => commit({blocks: next})
  const setBlock = (id: string, patch: Partial<BlockSpec>) => setBlocks(blocks.map((b) => (b.id === id ? {...b, ...patch} : b)))
  const published = upd.status === 'published'
  const phase = full.phases.find((p) => p.id === upd.phase_id)
  const info = (b: BlockSpec) => ({summary: summary(b, me, ctx.room), empty: isEmpty(b, me, ctx.room)})

  const addBlock = (type: BlockType) => {
    const b = newBlock(blocks, type)
    setBlocks([...blocks, b])
    setOpen(b.id)
  }
  const removeBlock = async (b: BlockSpec) => {
    const n = holds(b, me, ctx.room)
    const what = b.type === 'note' ? 'This note’s words are deleted with it.' : n ? `${summary(b, me, ctx.room) || BLOCK_NAME[b.type]} will not be shown to the client.` : ''
    if (what && !(await sure(`Remove “${BLOCK_NAME[b.type]}”? ${what}`, 'Remove'))) return
    setBlocks(blocks.filter((x) => x.id !== b.id))
    if (open === b.id) setOpen(null)
  }

  const saveSuggestion = async (key: string, text: string) => {
    if (!tpl) return
    try {
      setSaved(await api(`/templates/${encodeURIComponent(tpl)}/suggestions`, {method: 'PUT', json: {suggestions: {...saved, [key]: [...(saved[key] ?? []), text]}}}))
    } catch (e) { onFail(e) }
  }

  const phaseItems = full.items.filter((i) => !i.deleted && i.phase_id === upd.phase_id)
  const phaseNotes = full.notes.filter((n) => !n.supersededBy && n.phase_id === upd.phase_id)
  const checks = (title: string, list: {id: number; label: string; on: boolean; set: (on: boolean) => Promise<unknown>}[]) => (
    <Stack gap={2}>
      <Text size={1} weight="medium">{title}</Text>
      {list.length === 0 && <Text size={1} muted>Nothing in this phase yet.</Text>}
      <Stack gap={1} style={{maxHeight: 180, overflow: 'auto'}}>
        {list.map((c) => (
          <Flex key={c.id} as="label" gap={2} align="center">
            <Checkbox checked={c.on} onChange={(e) => direct(() => c.set(e.currentTarget.checked))} />
            <Text size={1}>{c.label}</Text>
          </Flex>
        ))}
      </Stack>
    </Stack>
  )
  const assignNote = (n: NoteRow) => (on: boolean) => api(`/notes/${n.id}/update`, {method: 'POST', json: {updateId: on ? upd.id : null}})
  const notesFor = (title: string, pick: (n: NoteRow) => boolean) =>
    checks(title, phaseNotes.filter(pick).map((n) => ({id: n.id, label: n.body.slice(0, 90), on: n.update_id === upd.id, set: assignNote(n)})))

  const content = (b: BlockSpec) => {
    switch (b.type) {
      case 'words':
        return <Typed label="Your words" multiline rows={6} value={d.words} onCommit={(v) => commit({words: v})} />
      case 'next':
        return <Typed label="What happens next" multiline value={d.next} onCommit={(v) => commit({next: v})} />
      case 'note':
        return <NoteFields block={b} onChange={(patch) => setBlock(b.id, patch)} />
      case 'video': {
        const looms = full.items.filter((i) => !i.deleted && i.kind === 'loom' && i.phase_id === upd.phase_id)
        return (
          <Stack gap={2}>
            <Text size={1} weight="medium">Video for this update</Text>
            <Select aria-label="Video for this update" value={String(upd.loom_item_id ?? '')} onChange={(e) => direct(() => api(`/updates/${upd.id}`, {method: 'PATCH', json: {loom_item_id: e.currentTarget.value ? Number(e.currentTarget.value) : null}}))}>
              <option value="">No video</option>
              {looms.map((l) => <option key={l.id} value={l.id}>{l.caption || `Video ${l.number}`}</option>)}
            </Select>
          </Stack>
        )
      }
      case 'set':
        return (
          <>
            <Stack gap={2}>
              <Text size={1} weight="medium">The set is made from</Text>
              <Select aria-label="The set is made from" value={d.setSource} onChange={(e) => commit({setSource: e.currentTarget.value === 'board' ? 'board' : 'items'})}>
                <option value="items">This update’s sketches</option>
                <option value="board">The moodboard</option>
              </Select>
            </Stack>
            {d.setSource === 'items' && checks('Sketches in this update', phaseItems.filter((i) => i.kind === 'sketch' || i.kind === 'image').map((i) => ({id: i.id, label: `${i.number}${i.caption ? `  ${i.caption}` : ''}`, on: i.update_id === upd.id, set: (on) => api(`/items/${i.id}/update`, {method: 'POST', json: {updateId: on ? upd.id : null}})})))}
          </>
        )
      case 'quote':
        return (
          <Stack gap={2}>
            <Text size={1} weight="medium">Quote from the client</Text>
            <Select aria-label="Quote from the client" value={String(upd.quote_note_id ?? '')} onChange={(e) => direct(() => api(`/updates/${upd.id}`, {method: 'PATCH', json: {quote_note_id: e.currentTarget.value ? Number(e.currentTarget.value) : null}}))}>
              <option value="">No quote</option>
              {phaseNotes.map((n) => <option key={n.id} value={n.id}>{n.body.slice(0, 80)}</option>)}
            </Select>
          </Stack>
        )
      case 'questions': return notesFor('Questions in this update', (n) => n.kind === 'decision' && !!n.is_question)
      case 'asked': return notesFor('Requests in this update', (n) => n.kind === 'change_request')
      case 'agreed': return notesFor('Decisions in this update', (n) => n.kind === 'decision' && !n.is_question && n.status === 'confirmed')
      default:
        return null
    }
  }

  const startFrom = async (id: string) => {
    const setup = id === 'room' ? undefined : setups.find((s) => s.id === id)
    const list = id === 'room' ? parseBlocks(full.room.order_json) ?? defaultOrder(full.room.status === 'closed' ? 'closed' : 'active') : setup?.blocks
    if (!list || !(await sure('Replace this update’s running order? Your wording on its blocks, and the pages you made by hand, go with it. Content (words, sketches, questions) stays.', 'Replace'))) return
    // hand pages name blocks by id, so the old ones cannot follow a new order; the setup's come in their place
    const {hand: _old, ...rest} = layoutOf({number: upd.number, layout: d.layout})
    setEditKey(null)
    await commit({blocks: list.map((b) => ({...b})), layout: setup?.hand ? {...rest, hand: setup.hand} : d.layout?.hand ? rest : d.layout})
  }
  const saveAsSetup = async () => {
    if (!tpl) return
    const name = (await ask('Name this setup'))?.trim()
    if (!name) return
    try {
      const id = `s${Date.now().toString(36)}`
      setSetups(await api(`/templates/${encodeURIComponent(tpl)}/setups`, {method: 'PUT', json: {setups: [...setups, {id, name, blocks, ...(d.layout?.hand ? {hand: d.layout.hand} : {})}]}}))
    } catch (e) { onFail(e) }
  }
  const makeRoomOrder = async () => {
    if (!(await sure('Use this running order for every new update in this room?', 'Make it the room’s order'))) return
    try {
      await api(roomUrl, {method: 'PATCH', json: {order_json: JSON.stringify(blocks)}})
      setFull({...full, room: {...full.room, order_json: JSON.stringify(blocks)}})
    } catch (e) { onFail(e) }
  }

  const publish = async () => {
    try {
      if (published) {
        const w = waiting.get(upd.id) ?? {}
        if (Object.keys(w).length) await api(`/updates/${upd.id}`, {method: 'PATCH', json: toRow(w)})
        waiting.delete(upd.id)
        setDirty(false)
        setUpd(await api<UpdateRow>(`/updates/${upd.id}`, {method: 'PATCH', json: {}}))
      } else {
        if (!(await sure(`Publish update ${upd.number}? Clients see it at once.`, 'Publish'))) return
        setUpd(await api<UpdateRow>(`/updates/${upd.id}/publish`, {method: 'POST', json: {}}))
      }
    } catch (e) { onFail(e) }
  }

  const layout = layoutOf({number: upd.number, layout: d.layout})
  const steer = (l: Layout) => commit({layout: l})
  const lattice = me.settings.lattice
  // an update made before running orders deals without a list: the client would not draw hand pages for it until it has one
  const listSaved = !!parseBlocks(upd.blocks_json)
  const editHand = editKey ? layout.hand?.[editKey] : undefined
  const edit: HandEdit | null = editKey && editHand ? {
    key: `${upd.number}:${editKey}`, hand: editHand, blocks, lattice,
    name: (id) => { const b = blocks.find((x) => x.id === id); return b ? blockLabel(b) : '' },
    onChange: (h) => steer(setHandPage(layout, editKey, h)),
  } : null
  const takeOverThis = (p: (typeof pages)[number]) => {
    const hp = takeOver(p, blocks, afterFor(pages, p, blocks), lattice, pages[0]?.tiles)
    if (!hp) return
    const key = newHandKey(layout, rand)
    steer(takeOverPage(layout, key, hp))
    setEditKey(key)
  }
  const giveBack = (key: string) => {
    steer(giveBackPage(layout, key))
    if (editKey === key) setEditKey(null)
  }

  return (
    <Flex data-composer style={{minHeight: '100%'}} align="stretch">
      {/* the form */}
      <Box style={{width: 'min(520px, 46%)', flex: 'none', overflow: 'auto', borderRight: '1px solid var(--card-border-color)'}} padding={3}>
        <Stack gap={4}>
          <Flex align="center" gap={2} wrap="wrap">
            <Button fontSize={1} padding={2} mode="bleed" text="Back to room" onClick={onBack} />
            <Text size={2} weight="semibold">Update {upd.number}</Text>
            <Text size={1} muted>{phase?.name}</Text>
            <Box flex={1} />
            {busy && <Text size={1} muted>{busy}…</Text>}
          </Flex>
          <Flex gap={3} wrap="wrap" align="flex-end">
            <Box flex={1} style={{minWidth: 140}}><Typed label="Date shown" value={d.dateLabel} onCommit={(v) => commit({dateLabel: v})} /></Box>
            <Stack gap={2} style={{minWidth: 200}}>
              <Text size={1} weight="medium">Start from</Text>
              <Select aria-label="Start from" value="" onChange={(e) => e.currentTarget.value && startFrom(e.currentTarget.value)}>
                <option value="">This update’s own order</option>
                <option value="room">The room’s order</option>
                {setups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Stack>
          </Flex>
          <Stack gap={2}>
            <Label size={1} muted>Running order</Label>
            <BlockList blocks={blocks} open={open} onOpen={setOpen} info={info} onChange={setBlocks} onAdd={addBlock} onRemove={removeBlock}
              body={(b) => <>{content(b)}<BlockWording block={b} saved={saved} onBlock={(nb) => setBlocks(blocks.map((x) => (x.id === b.id ? nb : x)))} onSaveSuggestion={saveSuggestion} /></>} />
          </Stack>
          <Flex gap={2} wrap="wrap">
            <Button fontSize={1} padding={2} mode="ghost" text="Save as setup" disabled={!tpl} onClick={saveAsSetup} />
            <Button fontSize={1} padding={2} mode="ghost" text="Make this the room’s order" onClick={makeRoomOrder} />
          </Flex>
          <Card padding={3} tone={published ? 'caution' : 'default'} style={{borderBottom: '4px solid var(--color-ink, #1a1a1a)'}}>
            <Flex align="center" gap={3} wrap="wrap">
              <Box flex={1}>
                <Text size={1}>
                  {published ? (dirty ? 'Published. Your changes below show only here until you publish them.' : `Published ${upd.date_label ?? ''}`.trim()) : 'A draft. Clients can’t see it yet.'}
                </Text>
              </Box>
              {(!published || dirty) && <Button tone="primary" text={published ? 'Publish changes' : 'Publish'} onClick={publish} />}
            </Flex>
          </Card>
        </Stack>
      </Box>

      {/* the preview */}
      <Box flex={1} style={{minWidth: 0, overflow: 'auto', background: '#eee'}}>
        <Flex gap={2} padding={2} wrap="wrap" align="center" style={{position: 'sticky', top: 0, zIndex: 2, background: '#fff', borderBottom: '1px solid #ddd'}}>
          <Button fontSize={1} padding={2} mode={phone ? 'ghost' : 'default'} text="Desktop" onClick={() => setPhone(false)} />
          <Button fontSize={1} padding={2} mode={phone ? 'default' : 'ghost'} text="Phone" onClick={() => setPhone(true)} />
          <Button fontSize={1} padding={2} mode={lines ? 'default' : 'ghost'} text="Lines" aria-pressed={lines} onClick={() => setLines(!lines)} />
          <Flex gap={1} align="center">
            <Text size={1}>Show as client, picks:</Text>
            <TextInput fontSize={1} padding={2} type="number" min={0} max={20} aria-label="Picks" value={picks} onChange={(e) => setPicks(Math.max(0, Number(e.currentTarget.value) || 0))} style={{width: 64}} />
          </Flex>
          <Box flex={1} />
          <Button fontSize={1} padding={2} mode="ghost" text="Deal" onClick={() => steer(deal(layout, rand))} />
        </Flex>
        {!phone && pages.length > 0 && (
          <Flex gap={1} padding={2} wrap="wrap" align="center">
            {pages.map((p, i) => (
              <Flex key={p.key} gap={1} align="center" style={{background: '#fff', padding: '2px 6px'}} data-page-controls={p.key}>
                <Text size={0} muted>Page {i + 1}</Text>
                {p.hand ? (
                  <>
                    <Button fontSize={0} padding={1} mode="bleed" text={editKey === p.hand ? 'Editing' : 'Edit'} aria-pressed={editKey === p.hand} onClick={() => setEditKey(editKey === p.hand ? null : p.hand!)} />
                    <Button fontSize={0} padding={1} mode="bleed" text="Give back" onClick={() => giveBack(p.hand!)} />
                  </>
                ) : isDealtKey(p.key) ? (
                  <>
                    <Button fontSize={0} padding={1} mode="bleed" text="Reshape" disabled={layout.locks.includes(p.key)} onClick={() => steer(reshape(layout, p.key, rand))} />
                    <Button fontSize={0} padding={1} mode="bleed" text={layout.locks.includes(p.key) ? 'Locked' : 'Lock'} aria-pressed={layout.locks.includes(p.key)} onClick={() => steer(toggleLock(layout, p.key, p.seed))} />
                    {p.type === 'page' && listSaved && <Button fontSize={0} padding={1} mode="bleed" text="Take over" onClick={() => takeOverThis(p)} />}
                  </>
                ) : null}
              </Flex>
            ))}
          </Flex>
        )}
        {!phone && edit && editKey && (
          <Box padding={2}>
            <HandEditor hand={edit.hand} blocks={blocks} ask={ask} onChange={edit.onChange} onGiveBack={() => giveBack(editKey)} />
          </Box>
        )}
        <Preview ctx={ctx} pages={pages} phone={phone} lines={lines} blob={env.blob} roomSlug={full.room.slug} edit={phone ? null : edit} />
      </Box>
    </Flex>
  )
}
