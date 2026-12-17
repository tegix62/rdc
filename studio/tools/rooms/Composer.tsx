/*
  THE COMPOSER (blocks spec §3, mockups A and B): one update, written on the
  left, drawn on the right by the client's own code. The left is the update's
  running order as a list of blocks, each opening to its content and its
  wording; the right is the live preview with Deal / Reshape / Lock.

  A draft saves as Chris leaves each field (and at once for a click, a drag or
  a switch). A published update is already in the client's room, so changes to
  it wait, shown in the preview, until "Publish changes".
*/
import {useCallback, useEffect, useMemo, useRef, useState, type ReactNode} from 'react'
import {isNarrow, useNarrow} from './narrow'
import {Box, Button, Flex, Select, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {defaultOrder, parseBlocks, REPEATABLE, type BlockSpec, type BlockType} from '../../../src/lib/rooms/deck/blocks'
import {Choice} from '../ControlStrip'
import {fromDeckFormat, toDeckFormat} from '../../../src/lib/layout/formats'
import type {ScreenFormat} from '../../../src/lib/layout/formats'
import {tryAnother as dealAnother} from '../../../src/lib/layout/tryAnother'
import {compose, composeRoom} from '../../../src/lib/rooms/deck/compose'
import {previewCtx, type View} from '../../../src/lib/rooms/deck/fromView'
import {afterFor, takeOver} from '../../../src/lib/rooms/deck/hand'
import {setDeckLattice} from '../../../src/lib/rooms/deck/grid'
import {renderPages} from '../../../src/lib/rooms/deck/render'
import {setPhoneLook, setPhoneHalf, HALF_KINDS, deal, giveBackPage, isDealtKey, layoutOf, newHandKey, reshape, setHandPage, takeOverPage, toggleLock} from '../../../src/lib/rooms/deck/steer'
import {movePage, pageBlockIds} from '../../../src/lib/rooms/deck/movePage'
import type {DeckUpdate} from '../../../src/lib/rooms/deck/types'
import type {DeckSettings, Layout} from '../../../src/lib/rooms/deckData'
import {BlockList} from './BlockList'
import {PhoneBlockList} from './PhoneBlockList'
import {PhoneLayoutBar} from './PhoneLayoutBar'
import {BrowseHint} from './BrowseHint'
import {PhonePageBar} from './PhonePageBar'
import {PhoneLooks, type LookKind} from './PhoneLooks'
import {PhoneBlockBar} from './PhoneBlockBar'
import {LayoutMachine} from './LayoutMachine'
import {gridChange, gridValue, useCustomLattices} from './customLattices'
import {phoneOrder} from '../../../src/lib/rooms/deck/phone'
import {ArrangeSheet} from './ArrangeSheet'
import {COPY} from './ui/copy'
import {RButton, R_CSS} from './ui/RButton'
import {FONT} from './ui/tokens'
import {Preview, type HandEdit} from './Preview'
import {HandEditor, blockLabel} from './HandEditor'
import {BlockWording, NoteFields, Typed} from './BlockWording'
import {ALWAYS, BLOCK_NAME, holds, isEmpty, newBlock, summary, withSketchesBlock, moveBlock as moveBlockTo} from './blocksUi'
import {DEFAULT_DISCLAIMER} from '../../lib/roomsWatermark'
import {LoomField, Section} from './UpdateForm'
import {DropZone, SketchDrop} from './SketchDrop'
import {MoodBoardPicker, type Pick} from './MoodBoardPicker'
import {ForYou} from './ForYou'
import {LinkDialog} from './LinkDialog'

/** Where a block's content is filled in, for the Rearrange list. */
/** What the composer needs from the Rooms tool: its calls, its in-page questions, its way to show a room file. */
export type Env = {
  api: <T = any>(path: string, init?: RequestInit & {json?: unknown}) => Promise<T>
  sure: (title: string, ok?: string) => Promise<boolean>
  ask: (title: string, initial?: string) => Promise<string | null>
  blob: (path: string) => Promise<string>
  /** the pictures served by number have changed hands (a reorder gives the numbers out again): fetch them afresh */
  forgetPictures?: () => void
  onFail: (e: unknown) => void
}

type Item = {id: number; phase_id: number; kind: string; number: number; caption: string | null; url?: string | null; update_id: number | null; deleted?: number; originalSaved?: boolean}
type NoteRow = {id: number; kind: string; body: string; phase_id: number | null; update_id: number | null; is_question?: number; status: string; supersededBy: number | null; answer?: 'yes' | 'no' | null; answered_by_person_id?: number | null}
type Full = {room: Record<string, any>; people?: {id: number; name: string; revoked: number}[]; phases: {id: number; name: string; status: string}[]; items: Item[]; notes: NoteRow[]; board?: {number: number; title: string | null; retired?: number}[]}
type UpdateRow = Record<string, any> & {id: number; number: number; phase_id: number; status: 'draft' | 'published'}
type Setup = {id: string; name: string; blocks: BlockSpec[]; hand?: Layout['hand']}

/** What Chris can change in an update. */
type Fields = {blocks: BlockSpec[]; words: string; next: string; dateLabel: string; layout: Layout | null; setSource: 'items' | 'board'; /** this update's look where it differs from the room's: grid, inside a set */ settings: Partial<DeckSettings>}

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
  if ('settings' in p) o.settings_json = JSON.stringify(p.settings ?? {})
  return o
}

const rand = () => crypto.getRandomValues(new Uint32Array(1))[0]

export function Composer({env, roomId, updateId, onBack, onChanged}: {env: Env; roomId: number; updateId: number; onBack?: () => void; onChanged?: () => void}) {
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
  /** a block just brought in with Add: shown even while it is still empty */
  const [fresh, setFresh] = useState<string | null>(null)
  const narrow = useNarrow()
  /** on a phone: one pane at a time, the form or the preview */
  const [pane, setPane] = useState<'form' | 'preview'>('form')
  // a phone opens on the phone preview: the desktop deck would be a postage stamp
  const [phone, setPhone] = useState(isNarrow)
  /** the shape the desktop deck is drawn in: 'wide' is 16:9, 'standard' is 3:2 (taller rows); hand edits made on either are the same page */
  const [fmt, setFmt] = useState<'wide' | 'standard'>('wide')
  /** the block touched in the phone preview */
  const [pSel, setPSel] = useState<string | null>(null)
  const customs = useCustomLattices()
  const [machine, setMachine] = useState(false)
  const [lines, setLines] = useState(false)
  const [picks, setPicks] = useState(0)
  const [busy, setBusy] = useState('')
  const [dirty, setDirty] = useState(false)
  const [sel, setSel] = useState(0)
  /** the page key that has no other layout to try (shown instead of a button that seems to do nothing) */
  const [onlyOne, setOnlyOne] = useState<string | null>(null)
  // the phone's Arrange panel: open or not, and the box it has selected
  const [arrange, setArrange] = useState(false)
  const [armSel, setArmSel] = useState(0)
  // a wide window has no Arrange panel: close it, so rotating back does not bring it back by itself
  useEffect(() => { if (!narrow) setArrange(false) }, [narrow])
  const [wide, setWide] = useState(false)
  const [whoFor, setWhoFor] = useState(false)
  const added = useRef<{name: string; link: string} | null>(null)
  const [disclaimer, setDisclaimer] = useState(DEFAULT_DISCLAIMER)
  useEffect(() => void api<{value: string | null}>('/settings/disclaimer').then((r) => r.value && setDisclaimer(r.value)).catch(() => {}), [api])

  const roomUrl = `/rooms/${roomId}`
  const fields = (u: UpdateRow, room: Record<string, any>): Fields => {
    const base: Fields = {
      blocks: parseBlocks(u.blocks_json) ?? parseBlocks(room.order_json) ?? defaultOrder(room.status === 'closed' ? 'closed' : 'active'),
      words: u.words ?? '',
      next: u.next ?? '',
      dateLabel: u.date_label ?? '',
      layout: null,
      setSource: u.set_source === 'board' ? 'board' : 'items',
      settings: {},
    }
    try { const st = u.settings_json ? JSON.parse(u.settings_json) : {}; if (st && typeof st === 'object') base.settings = st } catch { /* the room's look */ }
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

  const reload = useCallback(async () => {
    await Promise.all([loadFull(), loadView(), api<UpdateRow[]>(`${roomUrl}/updates`).then((l) => setUpd(l.find((x) => x.id === updateId) ?? null))])
  }, [api, loadFull, loadView, roomUrl, updateId])

  /** A change to something outside the update's own fields (which sketches, which questions): it applies at once. */
  const direct = useCallback(async (fn: () => Promise<unknown>) => {
    if (upd?.status === 'published' && !(await sure('This update is already in the client’s room. This change shows to them at once. Go ahead?', 'Change it now'))) return
    setBusy('Saving')
    try {
      await fn()
      await reload()
    } catch (e) { onFail(e) } finally { setBusy('') }
  }, [onFail, reload, sure, upd])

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
      settings: {...(view?.updates?.find((x) => x.number === upd.number)?.settings ?? {}), ...d.settings},
    } as {number: number} & Partial<DeckUpdate>
  }, [d, upd, view])

  const ctx = useMemo(() => (view && deckDraft ? previewCtx(view, {draft: deckDraft, picks: picks || undefined, base: `/for/${full?.room.slug ?? ''}`}) : null), [view, deckDraft, picks, full])
  const pages = useMemo(() => (ctx && upd ? composeRoom(ctx.room, ctx.updates, fmt).filter((p) => p.update === upd.number) : []), [ctx, upd, fmt])
  const me = ctx?.updates.find((u) => u.number === upd?.number) ?? null

  if (!full || !upd || !d || !view || !ctx || !me) return <Box padding={4}><Text size={1} muted>Loading…</Text></Box>

  const blocks = d.blocks
  const setBlocks = (next: BlockSpec[]) => commit({blocks: next})
  const setBlock = (id: string, patch: Partial<BlockSpec>) => setBlocks(blocks.map((b) => (b.id === id ? {...b, ...patch} : b)))
  const published = upd.status === 'published'
  const phase = full.phases.find((p) => p.id === upd.phase_id)
  const info = (b: BlockSpec) => ({summary: summary(b, me, ctx.room), empty: isEmpty(b, me, ctx.room)})

  const addBlock = (type: BlockType): string => {
    // a block already in the order but with nothing to show is brought into the list, not added twice
    const there = blocks.find((x) => x.type === type && !REPEATABLE.includes(type))
    if (there) { setFresh(there.id); return there.id }
    const b = newBlock(blocks, type)
    setBlocks([...blocks, b])
    setFresh(b.id)
    return b.id
  }
  // Sketches dropped in must show on the page with nothing more to do: bring in a Sketches block if the order has none,
  // and turn off "the mood board is this update's set" (it hides the sketches)
  const sketchesOnPage = async () => {
    const patch: Partial<Fields> = {}
    if (!blocks.some((b) => b.type === 'set')) patch.blocks = withSketchesBlock(blocks)
    if (d.setSource === 'board') patch.setSource = 'items'
    if (Object.keys(patch).length) await commit(patch)
  }
  const removeBlock = async (b: BlockSpec, confirmed = false) => {
    const n = holds(b, me, ctx.room)
    const what = b.type === 'note' ? 'This note’s words are deleted with it.' : n ? `${summary(b, me, ctx.room) || BLOCK_NAME[b.type]} will not be shown to the client.` : ''
    if (what && !confirmed && !(await sure(`Remove “${BLOCK_NAME[b.type]}”? ${what}`, 'Remove'))) return
    setBlocks(blocks.filter((x) => x.id !== b.id))
    if (open === b.id) setOpen(null)
  }

  const saveSuggestion = async (key: string, text: string) => {
    if (!tpl) return
    try {
      setSaved(await api(`/templates/${encodeURIComponent(tpl)}/suggestions`, {method: 'PUT', json: {suggestions: {...saved, [key]: [...(saved[key] ?? []), text]}}}))
    } catch (e) { onFail(e) }
  }

  /** Each block's own editor, right under its row: what you drop or type here is what the page shows. */
  const inline = (b: BlockSpec): ReactNode => {
    switch (b.type) {
      case 'words':
        return <Typed label="Your words" hideLabel multiline rows={6} value={d.words} onCommit={(v) => commit({words: v})} placeholder="What this update is, in your words. A blank line starts a new paragraph." />
      case 'next':
        return <Typed label="What happens next" hideLabel multiline value={d.next} onCommit={(v) => commit({next: v})} placeholder="What happens next, in your words." />
      case 'video':
        return (
          <LoomField url={loom?.url ?? null} onFail={onFail}
            onSet={(url) => direct(async () => {
              const form = new FormData()
              form.set('phaseId', String(upd.phase_id))
              form.set('kind', 'loom')
              form.set('url', url)
              form.set('updateId', String(upd.id))
              const it = await api<{id: number}>(`${roomUrl}/items`, {method: 'POST', body: form})
              await api(`/updates/${upd.id}`, {method: 'PATCH', json: {loom_item_id: it.id}})
            })}
            onRemove={() => direct(() => api(`/updates/${upd.id}`, {method: 'PATCH', json: {loom_item_id: null}}))} />
        )
      case 'set':
        return (
          <SketchDrop env={env} roomId={roomId} phaseId={upd.phase_id} updateId={upd.id} sent={published} items={sketches} disclaimer={disclaimer}
            onChanged={reload} onAdded={sketchesOnPage} confirmLive={liveOk} />
        )
      case 'board':
        return (
          <MoodBoardPicker env={env} roomId={roomId} phaseId={upd.phase_id} channel={full.room.arena_channel ?? ''} arena={full.board ?? []}
            images={full.items.filter((i) => !i.deleted && i.kind === 'image')} picks={picksOf}
            onPicks={(next) => direct(() => api(`/updates/${upd.id}`, {method: 'PATCH', json: {board_json: JSON.stringify(next)}}))}
            onChannel={async (url) => { try { await api(roomUrl, {method: 'PATCH', json: {arena_channel: url || null}}); await reload() } catch (e) { onFail(e) } }}
            onRefresh={async () => {
              setBusy('Reading Are.na')
              try {
                // a big channel copies in runs of a few dozen (one server request can't fetch 300 images): ask again until done
                for (let run = 0; run < 100; run++) {
                  const r = await api<{result: string; left: number; board: unknown[]}>(`${roomUrl}/arena/refresh`, {method: 'POST', json: {}})
                  if (r.result === 'failed') throw new Error('Are.na didn’t answer properly; what was copied so far stays.')
                  if (r.result !== 'partial') break
                  setBusy(`Copying from Are.na: ${r.board.length} of ${r.board.length + r.left}`)
                }
                await reload()
              } catch (e) { onFail(e) } finally { setBusy('') }
            }}
            onChanged={reload} />
        )
      case 'questions':
        return (
          <ForYou questions={questions} sent={published}
            onAdd={(body) => direct(() => api(`${roomUrl}/notes`, {method: 'POST', json: {kind: 'decision', source: 'call', body, phaseId: upd.phase_id, updateId: upd.id, isQuestion: true}}))}
            onAnswer={async (id, answer) => { try { await api(`/notes/${id}/answer`, {method: 'POST', json: {answer}}); await reload() } catch (e) { onFail(e) } }}
            onRemove={(id) => direct(() => api(`/notes/${id}`, {method: 'DELETE'}))} />
        )
      case 'files':
        return (
          <Stack gap={2}>
            <DropZone env={env} roomId={roomId} phaseId={upd.phase_id} updateId={upd.id} kind="file" disclaimer="" attr={{'data-files-drop': ''}}
              idle="Drop final files here, or click to choose. The client downloads them as they are." before={published ? liveOk : undefined} onDone={reload} />
            {files.map((f) => (
              <Flex key={f.id} gap={2} align="center">
                <Box flex={1}><Text size={1}>{f.caption || `File ${f.number}`}</Text></Box>
                <Button fontSize={1} padding={1} mode="bleed" tone="critical" text="Remove" onClick={() => direct(() => api(`/items/${f.id}`, {method: 'DELETE'}))} />
              </Flex>
            ))}
          </Stack>
        )
      case 'note':
        return <NoteFields block={b} onChange={(patch) => setBlock(b.id, patch)} />
      case 'quote':
        return (
          <Select aria-label="Quote from the client" value={String(upd.quote_note_id ?? '')} onChange={(e) => direct(() => api(`/updates/${upd.id}`, {method: 'PATCH', json: {quote_note_id: e.currentTarget.value ? Number(e.currentTarget.value) : null}}))}>
            <option value="">No quote</option>
            {full.notes.filter((n) => !n.supersededBy && !n.is_question).map((n) => <option key={n.id} value={n.id}>{n.body.slice(0, 80)}</option>)}
          </Select>
        )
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
    if (!(await sure('Start every new update in this room with this order of blocks?', 'Use for future updates'))) return
    try {
      await api(roomUrl, {method: 'PATCH', json: {order_json: JSON.stringify(blocks)}})
      setFull({...full, room: {...full.room, order_json: JSON.stringify(blocks)}})
    } catch (e) { onFail(e) }
  }

  const publish = async () => {
    try {
      // sketches whose full original has not arrived are complete for the client, but Chris should know before sending
      // read afresh: a batch may be running, and the page's copy is only as new as the last stop
      const nowItems = (await api<Full>(roomUrl)).items
      const waitingOriginals = nowItems.filter((i) => !i.deleted && i.update_id === upd.id && i.kind === 'sketch' && i.originalSaved === false).length
      if (waitingOriginals && !(await sure(waitingOriginals === 1 ? COPY.upload.sendWaitingOne : COPY.upload.sendWaiting.replace('{n}', String(waitingOriginals)), COPY.upload.sendAnyway))) return
      if (published) {
        const w = waiting.get(upd.id) ?? {}
        if (Object.keys(w).length) await api(`/updates/${upd.id}`, {method: 'PATCH', json: toRow(w)})
        waiting.delete(upd.id)
        setDirty(false)
        setUpd(await api<UpdateRow>(`/updates/${upd.id}`, {method: 'PATCH', json: {}}))
      } else {
        // nobody to send it to yet: ask who it is for, then send (the dialog does both)
        // read the room afresh: people may have been added or revoked from the bar below or the header since this opened
        const fresh = await api<Full>(roomUrl)
        setFull(fresh)
        const people = (fresh.people ?? []).filter((p) => !p.revoked)
        if (!people.length) return setWhoFor(true)
        const names = people.map((p) => p.name)
        const to = names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join(' and ')
        if (!(await sure(`Send Update ${upd.number} to ${to}? They see it at once.`, 'Send'))) return
        setUpd(await api<UpdateRow>(`/updates/${upd.id}/publish`, {method: 'POST', json: {}}))
      }
      onChanged?.()
    } catch (e) { onFail(e) }
  }

  const live = full.items.filter((i) => !i.deleted)
  const sketches = live.filter((i) => i.update_id === upd.id && i.kind === 'sketch')
  const files = live.filter((i) => i.update_id === upd.id && i.kind === 'file')
  const loom = upd.loom_item_id == null ? null : live.find((i) => i.id === upd.loom_item_id) ?? null
  const questions = full.notes.filter((n) => n.update_id === upd.id && n.kind === 'decision' && !!n.is_question && !n.supersededBy)
  let picksOf: Pick[] = []
  try { picksOf = JSON.parse(upd.board_json || '[]') } catch { /* unreadable: nothing picked */ }
  const hidden = new Set(blocks.filter((b) => b.id !== open && b.id !== fresh && !ALWAYS.includes(b.type) && isEmpty(b, me, ctx.room)).map((b) => b.id))
  const liveOk = () => sure('This update is already with the client. This change shows to them at once. Go ahead?', 'Change it now')

  const layout = layoutOf({number: upd.number, layout: d.layout})
  // the blocks that have a look to choose are exactly the ones the phone draws (sketches or board tiles, the board block, the next panel)
  const looksKinds: LookKind[] = me
    ? ([...new Set(phoneOrder(me as DeckUpdate, ctx!.room, me.settings, layout).map((b) => (b.kind === 'set' && b.ref === 'board' ? 'board' : b.kind)))].filter((k) => k === 'cover' || k === 'set' || k === 'board' || k === 'next') as LookKind[])
    : ['cover']
  const steer = (l: Layout) => commit({layout: l})
  // touching a block in the phone preview: the blocks the phone draws, in the order it draws them
  const phoneDrawn = me ? phoneOrder(me as DeckUpdate, ctx!.room, me.settings, layout).filter((b) => b.id) : []
  const pbIdx = phoneDrawn.findIndex((b) => b.id === pSel)
  const pb = pbIdx >= 0 ? phoneDrawn[pbIdx] : null
  const pbKind: LookKind | null = pb && (pb.kind === 'cover' || pb.kind === 'next' ? pb.kind : pb.kind === 'set' ? (pb.ref === 'board' ? 'board' : 'set') : null)
  const pbStep = (dir: -1 | 1) => { const t = phoneDrawn[pbIdx + dir]; if (!pb || !t) return; const to = blocks.findIndex((b) => b.id === t.id); const next = moveBlockTo(blocks, pb.id!, to); if (next !== blocks) commit({blocks: next}) }
  setDeckLattice(me.settings)
  const lattice = me.settings.lattice
  // an update made before running orders deals without a list: the client would not draw hand pages for it until it has one
  // (a sent update's unsent changes count: they are the list it will have once sent)
  const listSaved = !!parseBlocks(upd.blocks_json) || !!waiting.get(upd.id)?.blocks
  const at = Math.max(0, Math.min(sel, pages.length - 1))
  const cur = pages[at]
  const name = (id: string) => { const b = blocks.find((x) => x.id === id); return b ? blockLabel(b) : '' }
  const curHand = cur?.hand ? layout.hand?.[cur.hand] : undefined
  const locked = !!cur && layout.locks.includes(cur.key)
  const canRoll = !!cur && isDealtKey(cur.key) && !curHand && !locked
  // Try another layout: keep dealing until the page really looks different; a page with one piece may have only one way
  /** open a block's editor in the form, scroll to it and flash it */
  const focusBlock = (id: string) => {
    setOpen(id)
    setTimeout(() => { const el = document.querySelector<HTMLElement>(`[data-block-id="${id}"]`); el?.scrollIntoView({block: 'nearest', behavior: 'smooth'}); el?.animate([{outline: '2px solid #1e3a8a'}, {outline: '2px solid transparent'}], {duration: 1200}) }, 50)
  }
  /** a click on a block's bar: show the first page it appears on */
  const selectBlock = (id: string) => {
    const i = blocks.find((b) => b.id === id)?.type === 'cover' ? 0 : pages.findIndex((p) => pageBlockIds(p, blocks, layout).includes(id))
    if (i >= 0) setSel(i)
  }
  /** a click on the page: the block that piece comes from */
  const onPiece = (kind: string, key: string, blockId?: string) => {
    if (blockId) return focusBlock(blockId)
    const pg = pages.find((p) => p.key === key)
    const type = kind === 'cover-words' ? 'cover' : kind === 'decisions' ? 'questions' : kind
    const id = (kind === 'note' && pg?.lay.find((l) => l.kind === 'note')?.block) || (kind === 'set' && pg?.type === 'page' && /^\d+:b\d+$/.test(pg.key) ? blocks.find((b) => b.type === 'board')?.id : null) || blocks.find((b) => b.type === type)?.id
    if (id) focusBlock(id)
  }
  /** a thumbnail dragged on desktop, or Page earlier / later on a phone: pages[from] goes before pages[to] */
  const moveCurrentPage = (from: number, to: number) => { const r = movePage(pages, from, to, blocks, layout); if (!r) return; commit({blocks: r.blocks, layout: r.layout}); setSel(to > from ? to - 1 : to) }
  /** Page earlier / later can act only when movePage would move it (the cover stays first; a page may share its blocks with the next) */
  const canMovePage = (delta: -1 | 1) => !!cur && movePage(pages, at, delta < 0 ? at - 1 : at + 2, blocks, layout) !== null
  const tryAnother = () => {
    if (!cur) return
    // what shows: where everything sits (a redeal that moves nothing is not another layout)
    const looks = (html: string) => (html.match(/style="[^"]*"/g) ?? []).join('|')
    const was = looks(renderPages([cur], ctx, {inert: true}))
    const last = ctx.updates[ctx.updates.length - 1]?.number === me.number
    const r = dealAnother({
      tries: 16,
      was,
      next: () => {
        const next = reshape(layout, cur.key, rand)
        return {next, page: compose(me, ctx.room, me.settings, next, {last, format: fmt}).find((p) => p.key === cur.key)}
      },
      looks: (t) => (t.page ? looks(renderPages([t.page], ctx, {inert: true})) : was),
    })
    if (r.changed && r.value) { setOnlyOne(null); steer(r.value.next); return }
    setOnlyOne(cur.key)
  }
  // a dealt page is edited by hand the moment a box is dragged: it is taken over and moved in one change
  const dealtHand = cur && !curHand && isDealtKey(cur.key) && cur.type === 'page' && listSaved
    ? takeOver(cur, blocks, afterFor(pages, cur, blocks), lattice, pages[0]?.tiles) : null
  const arrangeOn = arrange && narrow && !phone
  // the box the Arrange panel has selected, kept inside the page's boxes (a block may be removed or the page may change under it)
  const armIdx = Math.min(armSel, Math.max(0, ((curHand ?? dealtHand)?.boxes.length ?? 1) - 1))
  const edit: HandEdit | null = cur && curHand ? {key: cur.key, hand: curHand, blocks, lattice, name, selected: arrangeOn ? armIdx : undefined, onChange: (h) => steer(setHandPage(layout, cur.hand!, h))}
    : cur && dealtHand ? {key: cur.key, hand: dealtHand, blocks, lattice, name, selected: arrangeOn ? armIdx : undefined, onChange: (h) => { const key = newHandKey(layout, rand); steer(setHandPage(takeOverPage(layout, key, dealtHand), key, h)) }}
    : null

  return (
    <Flex data-composer direction={narrow ? 'column' : 'row'} style={narrow ? {flex: '1 0 auto'} : {minHeight: '100%'}} align="stretch">
      {/* the form */}
      {/* the form scrolls on its own, so Send stays at its foot */}
      {/* On a phone only the open pane is on the page: a hidden Preview (its frames and all) left the Edit pane's top unpainted in iOS Safari. */}
      {(!narrow || pane === 'form') && (
      <Box data-form style={narrow
        // one column: the Rooms pane scrolls, so Send sticks to its edge
        ? {display: 'flex', width: '100%', flex: 'none', flexDirection: 'column', scrollPaddingBottom: 90}
        : {display: wide ? 'none' : 'flex', width: 'min(520px, 46%)', flex: 'none', overflow: 'auto', borderRight: '1px solid var(--card-border-color)', flexDirection: 'column', position: 'sticky', top: 0, maxHeight: 'calc(100vh - 150px)', scrollPaddingBottom: 90}}>
        <Stack gap={4} padding={3} style={{flex: '1 0 auto'}}>
          <Flex align="center" gap={2} wrap="wrap">
            {onBack && <Button fontSize={1} padding={2} mode="bleed" text="Back to room" onClick={onBack} />}
            <Text size={2} weight="semibold">Update {upd.number}</Text>
            <Box flex={1} />
            {busy && <Text size={1} muted>{busy}…</Text>}
          </Flex>

          <Section title="Stage">
            <Select aria-label="Stage" value={String(upd.phase_id)} onChange={(e) => { const v = Number(e.currentTarget.value); direct(() => api(`/updates/${upd.id}`, {method: 'PATCH', json: {phase_id: v}})) }}>
              {full.phases.map((ph) => <option key={ph.id} value={ph.id}>{ph.name}</option>)}
            </Select>
          </Section>

          {/* a phone gets one tidy row per block, one open at a time; desktop keeps the full list */}
          {(() => {
            const List = narrow ? PhoneBlockList : BlockList
            return <List blocks={blocks} open={open} onOpen={setOpen} info={info} onChange={setBlocks} onAdd={addBlock} onRemove={removeBlock} hidden={hidden} inline={inline} onSelect={selectBlock}
              body={(b) => <BlockWording block={b} saved={saved} onBlock={(nb) => setBlocks(blocks.map((x) => (x.id === b.id ? nb : x)))} onSaveSuggestion={saveSuggestion} />} />
          })()}

          <Section title="More" fold>
            <Typed label="Date shown" value={d.dateLabel} onCommit={(v) => commit({dateLabel: v})} placeholder="Filled in when you send" />
            <Flex gap={2} align="center">
              <Text size={1}>Preview as a client who picked</Text>
              <RoomsTextInput fontSize={1} padding={2} type="number" min={0} max={20} aria-label="Picks" value={picks} onChange={(e) => setPicks(Math.max(0, Number(e.currentTarget.value) || 0))} style={{width: 64}} />
              <Text size={1}>sketches</Text>
            </Flex>
          </Section>

          <details data-setups style={{borderTop: '1px solid #1a1a1a', paddingTop: 10}}>
            <summary data-plain style={{cursor: 'pointer', listStyle: 'none'}}><Text as="span" size={1} style={{display: 'inline'}}><b style={{fontWeight: 600}}>Setups</b> <span style={{color: '#666'}}>start over, or keep this order for later</span></Text></summary>
            <Flex gap={2} wrap="wrap" align="center" marginTop={3}>
              <Select fontSize={1} padding={2} aria-label="Start from" value="" onChange={(e) => e.currentTarget.value && startFrom(e.currentTarget.value)} style={{maxWidth: 240}}>
                <option value="">Start over from…</option>
                <option value="room">The room’s usual order</option>
                {setups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
              <Button fontSize={1} padding={2} mode="ghost" text="Save as setup" disabled={!tpl} onClick={saveAsSetup} />
              <Button fontSize={1} padding={2} mode="ghost" text="Use this layout for future updates" onClick={makeRoomOrder} />
            </Flex>
          </details>
        </Stack>

        {whoFor && (
          <LinkDialog title="Who is this for?" hint={`Update ${upd.number} goes to them, with their own link to the room.`} action="Add and send" onClose={() => { added.current = null; setWhoFor(false) }}
            onSubmit={async (name, email) => {
              try {
                // added, then the send failed: trying again sends to the person already added, not a second one
                const r = added.current?.name === name ? added.current : {...(await api<{link: string}>(`${roomUrl}/people`, {method: 'POST', json: {name, email: email || undefined}})), name}
                added.current = r
                setUpd(await api<UpdateRow>(`/updates/${upd.id}/publish`, {method: 'POST', json: {}}))
                await loadFull()
                onChanged?.()
                return {name, link: r.link}
              } catch (e) { onFail(e); return null }
            }} />
        )}
        {/* the footer: what sending does, always in view */}
        {!narrow && <Flex data-send align="center" gap={3} padding={3} style={{position: 'sticky', bottom: 0, flex: 'none', zIndex: 3, background: published && dirty ? '#fff8e1' : '#fff', borderTop: '1px solid #1a1a1a'}}>
          <Box flex={1}>
            <Text size={1}>
              {published ? (dirty ? 'Sent. Your changes show only here until you send them.' : `Sent ${upd.date_label ?? ''}`.trim()) : 'A draft. The client can’t see it yet.'}
            </Text>
          </Box>
          {(!published || dirty) && (
            <Button tone="primary" text={published ? 'Send changes' : 'Send to client'} onClick={publish} style={{borderBottom: '4px solid #001c5e'}} />
          )}
        </Flex>}
      </Box>
      )}

      {/* the preview */}
      {(!narrow || pane === 'preview') && (
      <Box flex={1} style={{minWidth: 0, overflow: narrow ? 'visible' : 'auto', background: '#eee'}}>
        <Flex gap={2} padding={2} wrap="wrap" align="center" style={{position: narrow ? 'static' : 'sticky', top: 0, zIndex: 2, background: '#fff', borderBottom: '1px solid #ddd'}}>
          <Choice<string>
            value={phone ? 'phone' : fromDeckFormat(fmt)}
            options={[
              {id: '16:9', label: '16:9', title: 'Desktop screens: where pages are laid out and hand-edited'},
              {id: '3:2', label: '3:2', title: 'The same pages on a taller screen (laptops, tablets, a window that is not full screen)'},
              {id: 'phone', label: 'Phone'},
            ]}
            onChange={(f) => { setArrange(false); if (f === 'phone') setPhone(true); else { setPhone(false); setFmt(toDeckFormat(f as ScreenFormat)) } }}
          />
          {!phone && fmt === 'standard' && <Text size={0} muted>Same layout on taller rows. Edits here and on 16:9 are the same.</Text>}
          {!phone && <Button data-machine-open fontSize={1} padding={2} mode={machine ? 'default' : 'ghost'} text={COPY.machine.open} aria-pressed={machine} disabled={!canRoll} title={canRoll ? 'Roll other layouts for this page' : COPY.machine.why} onClick={() => setMachine(!machine)} />}
          <Button fontSize={1} padding={2} mode={lines ? 'default' : 'ghost'} text="Lines" aria-pressed={lines} onClick={() => setLines(!lines)} />
          {!narrow && <Button data-wide fontSize={1} padding={2} mode={wide ? 'default' : 'ghost'} text={wide ? 'Show the form' : 'Wide pages'} aria-pressed={wide} title="Hide the form so the pages get the whole width: room for the grid" onClick={() => setWide(!wide)} />}
          <Box flex={1} />
          {wide && (!published || dirty) && <Button tone="primary" fontSize={1} padding={2} text={published ? 'Send changes' : 'Send to client'} onClick={publish} />}
          {!narrow && (<>
          <Select fontSize={1} padding={2} aria-label="Grid" title="The grid this update is laid out on" value={gridValue(me.settings)} onChange={(e) => commit({settings: gridChange({...d.settings}, e.currentTarget.value, customs)})} style={{width: 'auto'}}>
            <option value="six">Grid: six columns</option>
            <option value="rail">Grid: rail</option>
            <option value="mobile">Grid: Gerstner</option>
            {customs.map((c) => <option key={c.id} value={`custom:${c.id}`}>Grid: {c.name}</option>)}
            {me.settings.latticeDef && !customs.some((c) => c.id === me.settings.latticeDef!.id) && <option value={`custom:${me.settings.latticeDef.id}`}>Grid: {me.settings.latticeDef.name}</option>}
          </Select>
          <Select fontSize={1} padding={2} aria-label="Inside a set" title="How a set of sketches is laid out on its page" value={me.settings.inside} onChange={(e) => commit({settings: {...d.settings, inside: e.currentTarget.value as DeckSettings['inside']}})} style={{width: 'auto'}}>
            <option value="dealt">Sets: dealt</option>
            <option value="grid">Sets: grid</option>
            <option value="cluster">Sets: cluster</option>
            <option value="browse">Sets: browse</option>
            <option value="gather">Sets: gather</option>
            <option value="gatherL">Sets: gather, lead left</option>
            <option value="gatherR">Sets: gather, lead right</option>
          </Select>
          <Button fontSize={1} padding={2} mode="ghost" text="Shuffle all layouts" title="Deals every page afresh; pages you kept or made by hand stay" onClick={() => steer(deal(layout, rand))} />
          </>)}
          {narrow && (
            <PhoneLayoutBar showGrid={!phone} lattice={gridValue(me.settings)} inside={me.settings.inside}
              customs={[...customs.map((c) => [`custom:${c.id}`, c.name] as [string, string]), ...(me.settings.latticeDef && !customs.some((c) => c.id === me.settings.latticeDef!.id) ? [[`custom:${me.settings.latticeDef.id}`, me.settings.latticeDef.name] as [string, string]] : [])]}
              onLattice={(v) => commit({settings: gridChange({...d.settings}, v, customs)})}
              onInside={(v) => commit({settings: {...d.settings, inside: v as DeckSettings['inside']}})}
              onShuffle={() => steer(deal(layout, rand))} />
          )}
        </Flex>
        {phone && pb && (
          <PhoneBlockBar name={BLOCK_NAME[blocks.find((b) => b.id === pb.id)?.type ?? 'note']} kind={pbKind} looks={layout.phoneLooks ?? {}} browseOn={me.settings.inside === 'browse'}
            canEarlier={pbIdx > 1} canLater={pbIdx < phoneDrawn.length - 1 && pb.kind !== 'cover'}
            onEarlier={() => pbStep(-1)} onLater={() => pbStep(1)} onLook={(kind, look) => steer(setPhoneLook(layout, kind, look))}
            half={(HALF_KINDS as readonly string[]).includes(pb.kind) ? !!layout.phoneHalf?.includes(pb.id!) : null} onHalf={(on) => steer(setPhoneHalf(layout, pb.id!, on))}
            onWords={() => focusBlock(pb.id!)} onDone={() => setPSel(null)} />
        )}
        {phone && !pb && blocks.length > 0 && <Text size={1} style={{padding: '0 12px'}}>{COPY.phoneBlock.hint}</Text>}
        {phone && (
          <PhoneLooks looks={layout.phoneLooks ?? {}} onLook={(kind, look) => steer(setPhoneLook(layout, kind, look))} browseOn={me.settings.inside === 'browse'}
            kinds={looksKinds} />
        )}
        <BrowseHint count={sketches.length} inside={me.settings.inside} onUse={() => commit({settings: {...d.settings, inside: 'browse'}})} />
        {narrow && !phone && cur && (
          <Box padding={2} style={{background: '#fff'}}>
            <PhonePageBar at={at} count={pages.length} kept={locked} hand={!!curHand} onlyOne={onlyOne === cur.key} canTry={isDealtKey(cur.key) && !curHand}
              onPrev={() => { setArrange(false); setSel(Math.max(0, at - 1)) }} onNext={() => { setArrange(false); setSel(Math.min(pages.length - 1, at + 1)) }}
              onTry={tryAnother} onKeep={() => steer(toggleLock(layout, cur.key, cur.seed))} onBack={() => curHand && cur.hand && steer(giveBackPage(layout, cur.hand))}
              onArrange={!arrangeOn && (edit || (!curHand && isDealtKey(cur.key) && cur.type === 'page' && !listSaved))
                ? async () => { setArmSel(0); if (!listSaved) await commit({blocks}); setArrange(true) } // an update from before running orders gets its list saved first
                : undefined} />
          </Box>
        )}
        {!narrow && !phone && cur && (
          <Flex data-page-bar gap={2} padding={2} wrap="wrap" align="center" style={{margin: '8px 8px 0 190px', minHeight: 64, background: '#fff', border: '1px solid #1a1a1a', borderBottom: 0}}>
            <Text size={1} weight="medium">Page {at + 1} of {pages.length}</Text>
            {curHand ? (
              <>
                <Text size={1} muted>Made by hand</Text>
                <Button fontSize={1} padding={2} mode="ghost" text="Back to automatic" onClick={() => steer(giveBackPage(layout, cur.hand!))} />
              </>
            ) : isDealtKey(cur.key) ? (
              <>
                <Button fontSize={1} padding={2} mode="ghost" text="Try another layout" disabled={locked} onClick={tryAnother} />
                <Button fontSize={1} padding={2} mode={locked ? 'default' : 'ghost'} text="Keep this layout" aria-pressed={locked} onClick={() => steer(toggleLock(layout, cur.key, cur.seed))} />
                {onlyOne === cur.key ? <Text size={1} muted data-only-one>This page only has one layout.</Text> : dealtHand && <Text size={1} muted>Drag a box to move it, an edge to resize.</Text>}
              </>
            ) : null}
          </Flex>
        )}
        <Box padding={2}>
        {machine && canRoll && !phone && cur && (
          <LayoutMachine cur={cur} layout={layout} me={me as DeckUpdate} ctx={ctx} fmt={fmt} last={ctx.updates[ctx.updates.length - 1]?.number === me.number} rand={rand} blob={env.blob} roomSlug={full.room.slug}
            onTake={(seed) => { setOnlyOne(null); steer({...layout, pages: {...layout.pages, [cur.key]: seed}, locks: [...layout.locks], loose: 1}) }} onClose={() => setMachine(false)} />
        )}
        <Preview ctx={ctx} pages={pages} phone={phone} compact={narrow} lines={lines} blob={env.blob} roomSlug={full.room.slug} edit={phone ? null : edit} selected={at} onSelect={(i) => { setSel(i); const id = pages[i] && pageBlockIds(pages[i], blocks, layout)[0]; if (id) focusBlock(id) }} onPiece={onPiece} only={me.number} onMovePage={moveCurrentPage} onPhoneBlock={phone && blocks.length ? (id) => setPSel(id === pSel ? null : id) : undefined} phoneSel={phone ? pSel : null} />
        </Box>
        {arrangeOn && edit && (
          <ArrangeSheet hand={edit.hand} blocks={blocks} lattice={lattice} name={name} selected={armIdx} onSelect={setArmSel} onChange={edit.onChange}
            canEarlier={canMovePage(-1)} canLater={canMovePage(1)} onClose={() => setArrange(false)}
            onMovePage={(delta) => moveCurrentPage(at, delta < 0 ? at - 1 : at + 2)} />
        )}
        {/* below the preview, so the first drag (which makes it appear) never pushes the page or the rail down */}
        {!phone && curHand && cur?.hand && (
          <Box padding={2} style={{marginLeft: 182}}>
            <HandEditor hand={curHand} blocks={blocks} ask={ask} onChange={(h) => steer(setHandPage(layout, cur.hand!, h))} />
          </Box>
        )}
      </Box>
      )}

      {/* On a phone the bar is at the foot of the screen in both panes: Edit | Preview, and Send. It is data-send too, as the desktop footer is. */}
      {narrow && (
        <Flex data-phone-bar data-send align="center" gap={3} style={{position: 'sticky', bottom: 0, zIndex: 4, flex: 'none', marginTop: 'auto', background: '#fff', padding: '8px 12px 14px'}}>
          <style>{R_CSS}</style>
          <Flex data-pane-tabs flex="none">
            {(['form', 'preview'] as const).map((k) => (
              <button key={k} type="button" data-rfocus aria-pressed={pane === k} onClick={() => setPane(k)}
                style={{all: 'unset', boxSizing: 'border-box', height: 48, padding: '0 18px', display: 'flex', alignItems: 'center', cursor: 'pointer', font: `600 15px ${FONT.head}`, border: '1px solid #1a1a1a', borderLeftWidth: k === 'preview' ? 0 : 1, background: pane === k ? '#1a1a1a' : '#fff', color: pane === k ? '#fff' : '#1a1a1a'}}>
                {k === 'form' ? COPY.bar.edit : COPY.bar.preview}
              </button>
            ))}
          </Flex>
          {(!published || dirty) ? (
            <RButton variant="primary" style={{flex: 1}} onClick={publish}>{published ? COPY.bar.sendChanges : COPY.bar.send}</RButton>
          ) : (
            <Box flex={1}><span style={{fontFamily: FONT.body, fontSize: 14, color: '#1a1a1a'}}>{`${COPY.bar.sent} ${upd.date_label ?? ''}`.trim()}</span></Box>
          )}
        </Flex>
      )}
    </Flex>
  )
}
