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
import {createPortal} from 'react-dom'
import {IconButton} from '../button'
import {useSteps, useUndoKeys} from '../undo'
import {isNarrow, useNarrow} from './narrow'
import {useRetry} from './retry'
import {Box, Flex, Select, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {defaultOrder, parseBlocks, REPEATABLE, type BlockSpec, type BlockType} from '../../../src/lib/rooms/deck/blocks'
import {fromDeckFormat, toDeckFormat} from '../../../src/lib/layout/formats'
import type {ScreenFormat} from '../../../src/lib/layout/formats'
import {tryAnother as dealAnother} from '../../../src/lib/layout/tryAnother'
import {compose, composeRoom} from '../../../src/lib/rooms/deck/compose'
import {previewCtx, type View} from '../../../src/lib/rooms/deck/fromView'
import {afterFor, takeOver} from '../../../src/lib/rooms/deck/hand'
import {renderPages} from '../../../src/lib/rooms/deck/render'
import {setPhoneLook, deal, giveBackPage, isDealtKey, layoutOf, newHandKey, reshape, setHandPage, takeOverPage, toggleLock} from '../../../src/lib/rooms/deck/steer'
import {movePage, pageBlockIds} from '../../../src/lib/rooms/deck/movePage'
import type {DeckUpdate} from '../../../src/lib/rooms/deck/types'
import type {DeckSettings, Layout} from '../../../src/lib/rooms/deckData'
import {BlockList} from './BlockList'
import {PhoneBlockList} from './PhoneBlockList'
import {BrowseHint} from './BrowseHint'
import {PhonePageBar} from './PhonePageBar'
import {NEW_NOTE, addElement, addPageAfter, withoutBlock, type Added, type Rect} from '../../../src/lib/rooms/deck/elements'
import {ElementChooser, type ElementKind} from './ElementChooser'
import {UploadPanel} from './UploadPanel'
import {FORMATS} from '../../../src/lib/rooms/deck/grid'
import {PhoneLooks, type LookKind} from './PhoneLooks'
import {LayoutBar} from './LayoutBar'
import {PhoneBlockBar} from './PhoneBlockBar'
import {moveRelative, visibleBlockIds} from './phoneEdit'
import {phoneOrder} from '../../../src/lib/rooms/deck/phone'
import {ArrangeSheet} from './ArrangeSheet'
import {COPY} from './ui/copy'
import {RButton} from '../button'
import {COLOR, FONT} from '../look'
import {Preview, type HandEdit} from './Preview'
import type {WordsAt} from './previewWords'
import {HandEditor, blockLabel} from './HandEditor'
import {BlockWording, NoteFields, Typed} from './BlockWording'
import {ALWAYS, BLOCK_NAME, choiceTypes, isEmpty, newBlock, summary, withSketchesBlock, type AddId} from './blocksUi'
import {Group, SETS} from './LayoutBar'
import {RoomsCheckbox} from './RoomsCheckbox'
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

/** What was changed in a draft and is not saved yet, for this visit. A save that failed leaves it here, and the next one takes it along. */
const unsaved = new Map<number, Partial<Fields>>()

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

export function Composer({env, roomId, updateId, clientState, onBack, onChanged}: {env: Env; roomId: number; updateId: number; /** the contract and payment as they stand: a change in People redraws the preview */ clientState?: string; onBack?: () => void; onChanged?: () => void}) {
  const {api, sure, ask, onFail} = env
  const [full, setFull] = useState<Full | null>(null)
  const begin = useRef<{at: `note:${string}:heading` | null}>({at: null}) // the text just added, to type in
  const [addNote, setAddNote] = useState('') // why the last add did nothing
  const [chooser, setChooser] = useState<{at: {left: number; top: number}; rect?: Rect; cell?: boolean} | null>(null) // what to put in a drawn area, or from the plus
  const [imageFiles, setImageFiles] = useState<{files: File[]; rect?: Rect; before: number} | null>(null) // pictures going up to become an image on the page
  const imageInput = useRef<HTMLInputElement>(null)
  const imageRect = useRef<Rect | undefined>(undefined)
  const imageCell = useRef(false)
  const [upd, setUpd] = useState<UpdateRow | null>(null)
  const [view, setView] = useState<View | null>(null)
  const [d, setD] = useState<Fields | null>(null)
  /** words as they are being typed on the preview: the panel shows them too */
  const [typedNow, setTypedNow] = useState<{at: WordsAt; value: string} | null>(null)
  const dRef = useRef<Fields | null>(null)
  const [tpl, setTpl] = useState<string | null>(null)
  const [saved, setSaved] = useState<Record<string, string[]>>({})
  const [setups, setSetups] = useState<Setup[]>([])
  const [open, setOpen] = useState<string | null>(null)
  /** a block just brought in with Add: shown even while it is still empty */
  const [fresh, setFresh] = useState<string[]>([]) // blocks brought in here: they stay in the list while they are empty
  const narrow = useNarrow()
  /** on a phone: one pane at a time, the form or the preview */
  const [pane, setPane] = useState<'form' | 'preview'>('form')
  /** the block whose words to open when the Content pane comes up (Words on the Layout tray) */
  const [wordsFor, setWordsFor] = useState<string | null>(null)
  // a phone opens on the phone preview: the desktop deck would be a postage stamp
  const [phone, setPhone] = useState(isNarrow)
  /** the shape the desktop deck is drawn in: 'wide' is 16:9, 'standard' is 3:2 (taller rows); hand edits are made on 16:9 */
  const [fmt, setFmt] = useState<'wide' | 'standard'>('wide')
  const [lines, setLines] = useState(false)
  const [picks, setPicks] = useState(0)
  const [busy, setBusy] = useState('')
  const [dirty, setDirty] = useState(false)
  const [sel, setSel] = useState(0)
  // Undo and Redo: every change to this update, while it is open. What they cannot bring back asks first
  const {steps, remember, undo, redo, canUndo, canRedo} = useSteps(() => (upd && dRef.current ? {...upd, ...dRef.current} : null), (step) => {
    if (!upd) return
    if (Object.keys(step).some((k) => !(k in dRef.current!))) return void patchRow(step, false)
    void commit(step, false)
    // a sent update back as the client has it: nothing is waiting to be sent
    if (steps.current.undo.length === asSent.current) { waiting.delete(upd.id); setDirty(false) }
  })
  useUndoKeys(undo, redo)
  /** how many steps deep a sent update is what the client has (-1: changes from an earlier visit are waiting) */
  const asSent = useRef(0)
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const [undoAt, setUndoAt] = useState<Element | null>(null)
  useEffect(() => setUndoAt(document.querySelector('[data-undo-slot]')), [narrow])
  /** the page key that has no other layout to try (shown instead of a button that seems to do nothing) */
  const [onlyOne, setOnlyOne] = useState<string | null>(null)
  // the phone's Arrange panel: open or not, and the box it has selected
  // on a phone the page you are on is open for editing by hand: Done hides the controls for this page only
  const [armClosed, setArmClosed] = useState(false)
  const setArrange = (open: boolean) => setArmClosed(!open)
  const [armSel, setArmSel] = useState(0)
  // the block selected in the Phone preview
  const [phoneSel, setPhoneSel] = useState<string | null>(null)
  // a wide window has no Arrange panel: close it, so rotating back does not bring it back by itself
  useEffect(() => { if (!narrow) setArmClosed(false) }, [narrow])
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
    return {...base, ...(waiting.get(u.id) ?? {}), ...(unsaved.get(u.id) ?? {})}
  }

  const loadView = useCallback(async () => setView(await api<View>(`${roomUrl}/preview?update=${updateId}`)), [api, roomUrl, updateId])
  const loadFull = useCallback(async () => setFull(await api<Full>(roomUrl)), [api, roomUrl])

  /** Saves what is unsaved in this draft, one save after another: an Undo pressed quickly must not arrive before the change it takes back. */
  const save = useCallback(() => {
    const mine = saving.current.then(async () => {
      const left = unsaved.get(updateId)
      if (!left) return
      setUpd(await api<UpdateRow>(`/updates/${updateId}`, {method: 'PATCH', json: toRow(left)}))
      const rest = Object.entries(unsaved.get(updateId) ?? {}).filter(([k, v]) => v !== left[k as keyof Fields])
      if (rest.length) unsaved.set(updateId, Object.fromEntries(rest))
      else unsaved.delete(updateId)
    })
    saving.current = mine.catch(() => {})
    return mine
  }, [api, updateId])
  /** Send delivers what is saved, so what is on the screen is saved first. If it cannot be, nothing goes. */
  const sendDraft = async () => { await saveFirst(); return api<UpdateRow>(`/updates/${updateId}/publish`, {method: 'POST', json: {}}) }
  const saveFirst = () => save().catch((e) => { if (e instanceof Error) e.message = `${COPY.common.notSent} ${e.message}`; throw e })
  const [tries, setTries] = useState(0)
  useRetry(() => { if (!full) setTries((n) => n + 1); else save().catch(onFail) })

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
        const held = u.status === 'published' && waiting.has(u.id)
        asSent.current = held ? -1 : 0
        setDirty(held)
        await save()
      } catch (e) { onFail(e) }
    })()
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateId, tries])

  const shownState = useRef(clientState)
  useEffect(() => {
    if (shownState.current === clientState) return
    shownState.current = clientState
    loadView().catch(onFail)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientState])

  /** Change fields: a draft saves now; a published update holds the change until "Publish changes". */
  const commit = useCallback(async (patch: Partial<Fields>, keep = true) => {
    if (!upd) return
    if (keep) {
      if (steps.current.undo.length < asSent.current) asSent.current = -1
      remember(Object.fromEntries(Object.keys(patch).map((k) => [k, dRef.current![k as keyof Fields]])))
    }
    const next = {...dRef.current!, ...patch}
    dRef.current = next
    setD(next)
    if (upd.status === 'published') {
      waiting.set(upd.id, {...(waiting.get(upd.id) ?? {}), ...patch})
      setDirty(true)
      return
    }
    unsaved.set(upd.id, {...unsaved.get(upd.id), ...patch})
    setBusy('Saving')
    try {
      await save()
    } catch (e) { onFail(e) } finally { setBusy('') }
  }, [onFail, remember, save, steps, upd])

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

  /** the update's stage, video, quote and mood board. In a sent update these show to the client at once (it asks), so Undo does not reach them */
  const patchRow = (json: Record<string, unknown>, keep = true) => {
    const before = upd && Object.fromEntries(Object.keys(json).map((k) => [k, upd[k] ?? (k === 'board_json' ? '[]' : null)]))
    return direct(async () => {
      await api(`/updates/${updateId}`, {method: 'PATCH', json})
      if (keep && before && upd?.status === 'draft') remember(before)
    })
  }

  const blocksNow = useRef<BlockSpec[]>([])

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

  const ctx = useMemo(() => (view && deckDraft ? previewCtx(view, {draft: deckDraft, picks: picks || undefined, base: `/for/${full?.room.slug ?? ''}`, tagBlocks: true}) : null), [view, deckDraft, picks, full])
  const pages = useMemo(() => (ctx && upd ? composeRoom(ctx.room, ctx.updates, fmt).filter((p) => p.update === upd.number) : []), [ctx, upd, fmt])
  const me = ctx?.updates.find((u) => u.number === upd?.number) ?? null

  if (!full || !upd || !d || !view || !ctx || !me) return <Box padding={4}><Text size={1} muted>Loading</Text></Box>

  const blocks = d.blocks
  blocksNow.current = blocks // an upload ends long after the render that started it
  const setBlocks = (next: BlockSpec[]) => commit({blocks: next})
  const setBlock = (id: string, patch: Partial<BlockSpec>) => setBlocks(blocks.map((b) => (b.id === id ? {...b, ...patch} : b)))
  const published = upd.status === 'published'
  const phase = full.phases.find((p) => p.id === upd.phase_id)
  const info = (b: BlockSpec) => ({summary: summary(b, me, ctx.room), empty: isEmpty(b, me, ctx.room) && !(b.type === 'words' && typedNow?.at === 'words' && typedNow.value.trim())})

  // one choice may bring in more than one block (Asked and agreed); a kind already in the order is shown, not added twice
  const addChoice = (choice: AddId): string => {
    let list = blocks
    const brought: string[] = []
    for (const type of choiceTypes(choice, blocks)) {
      const there = list.find((x) => x.type === type && !REPEATABLE.includes(type))
      if (there) { brought.push(there.id); continue }
      const b = newBlock(list, type)
      list = [...list, b]
      brought.push(b.id)
    }
    if (list !== blocks) setBlocks(list)
    setFresh((f) => [...f, ...brought])
    return brought[0]
  }
  /** this block takes another's place: the same spot in the order, and hand pages stop naming the old one */
  const swapBlock = async (old: BlockSpec, type: BlockType, patch: Partial<Fields> = {}) => {
    const next = blocks.find((x) => x.type === type) ?? newBlock(blocks, type)
    const r = withoutBlock(blocks.filter((x) => x.id !== next.id), layout, old.id)
    const list = [...r.blocks]
    list.splice(Math.max(1, blocks.indexOf(old)), 0, next)
    setFresh((f) => [...f, next.id])
    setOpen(null)
    await commit({blocks: list, ...(r.layout === layout ? {} : {layout: r.layout}), ...patch})
  }
  /** new pictures join the group they were dropped on */
  const addToGroup = async (id: string, added: {id: number}[]) => {
    const join = (list: BlockSpec[]) => list.map((x) => (x.id === id ? {...x, items: [...new Set([...(x.items ?? []), ...added.map((a) => a.id)])]} : x))
    // a sent update shows new pictures at once, so their group goes with them rather than waiting for Send changes
    if (published) {
      const sentList = parseBlocks(upd.blocks_json) ?? defaultOrder(full.room.status === 'closed' ? 'closed' : 'active')
      const here = blocksNow.current.find((x) => x.id === id)
      const list = sentList.some((x) => x.id === id) || !here ? sentList : [...sentList, here]
      try { await api(`/updates/${upd.id}`, {method: 'PATCH', json: {blocks_json: JSON.stringify(join(list))}}) } catch (e) { onFail(e) }
    }
    await commit({blocks: join(blocksNow.current)})
  }
  // Sketches dropped in must show on the page with nothing more to do: bring in a Sketches block if the order has none,
  // and turn off "the mood board is this update's set" (it hides the sketches)
  const sketchesOnPage = async () => {
    const patch: Partial<Fields> = {}
    if (!blocks.some((b) => b.type === 'set')) patch.blocks = withSketchesBlock(blocks)
    if (d.setSource === 'board') patch.setSource = 'items'
    if (Object.keys(patch).length) await commit(patch)
  }
  const removeBlock = (b: BlockSpec) => {
    // hand pages that followed it or held it are re-pointed, so none jumps to the front or lingers empty
    const r = withoutBlock(blocks, layout, b.id)
    commit(r.layout === layout ? {blocks: r.blocks} : {blocks: r.blocks, layout: r.layout})
    if (open === b.id) setOpen(null)
  }

  const saveSuggestion = async (key: string, text: string) => {
    if (!tpl) return
    try {
      setSaved(await api(`/templates/${encodeURIComponent(tpl)}/suggestions`, {method: 'PUT', json: {suggestions: {...saved, [key]: [...(saved[key] ?? []), text]}}}))
    } catch (e) { onFail(e) }
  }

  /* typing on the preview: one change, through commit, when it stops (Undo, saving and Send changes as for the panel) */
  const stored = (at: WordsAt, f: Fields = dRef.current!): string => {
    if (at === 'words' || at === 'next') return f[at]
    const [, id, key] = at.split(':')
    return f.blocks.find((b) => b.id === id)?.[key as 'heading' | 'text'] ?? ''
  }
  const shown = (at: WordsAt) => (typedNow?.at === at ? typedNow.value : stored(at, d))
  const typedOnPage = (at: WordsAt, value: string) => {
    if (value === stored(at)) return
    if (at === 'words' || at === 'next') return void commit({[at]: value})
    const [, id, key] = at.split(':')
    void commit({blocks: dRef.current!.blocks.map((b) => (b.id === id ? {...b, [key]: value} : b))})
  }

  /** Each block's own editor, right under its row: what you drop or type here is what the page shows. */
  const inline = (b: BlockSpec): ReactNode => {
    switch (b.type) {
      case 'words':
        return <Typed label="Your words" hideLabel multiline rows={6} value={shown('words')} onCommit={(v) => commit({words: v})} placeholder="What this update is, in your words. A blank line starts a new paragraph." />
      case 'next':
        return <Typed label="What happens next" hideLabel multiline value={shown('next')} onCommit={(v) => commit({next: v})} placeholder="What happens next, in your words." />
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
              if (!published) remember({loom_item_id: upd.loom_item_id ?? null})
            })}
            onRemove={() => patchRow({loom_item_id: null})} />
        )
      case 'set':
        return (
          <Stack gap={3}>
          <SketchDrop env={env} roomId={roomId} phaseId={upd.phase_id} updateId={upd.id} sent={published} items={sketches} all={allSketches} disclaimer={disclaimer}
            onChanged={reload} onAdded={sketchesOnPage} confirmLive={liveOk} />
          {me.settings.inside !== 'large' && sketches.length > 0 && (
            <label data-show-large style={{display: 'flex', gap: 10, alignItems: 'center', minHeight: 44, cursor: 'pointer'}}>
              <RoomsCheckbox aria-label="Also show a few large" checked={me.settings.media !== 0 && blocks.some((x) => x.type === 'media')}
                onChange={(e) => {
                  const on = e.currentTarget.checked
                  const rest = blocks.filter((x) => x.type !== 'media')
                  const at = rest.findIndex((x) => x.id === b.id)
                  if (on) rest.splice(at + 1, 0, newBlock(blocks, 'media'))
                  commit({blocks: rest, ...(on && !me.settings.media ? {settings: {...d.settings, media: 2}} : {})})
                }} />
              <Text size={1}>Also show a few large, on their own page</Text>
            </label>
          )}
          </Stack>
        )
      case 'board':
        return (
          <MoodBoardPicker env={env} roomId={roomId} phaseId={upd.phase_id} channel={full.room.arena_channel ?? ''} arena={full.board ?? []}
            images={full.items.filter((i) => !i.deleted && i.kind === 'image')} picks={picksOf}
            onPicks={(next) => patchRow({board_json: JSON.stringify(next)})}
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
            onRemove={async (id) => { if (await sure('Remove this question?', 'Remove')) await direct(() => api(`/notes/${id}`, {method: 'DELETE'})) }} />
        )
      case 'files':
        return (
          <Stack gap={2}>
            <DropZone env={env} roomId={roomId} phaseId={upd.phase_id} updateId={upd.id} kind="file" disclaimer="" attr={{'data-files-drop': ''}}
              button="Add final files" idle="Drop final files here, or click to choose. The client downloads them as they are." before={published ? liveOk : undefined} onDone={reload} />
            {files.map((f) => (
              <Flex key={f.id} gap={2} align="center">
                <Box flex={1}><Text size={1}>{f.caption || `File ${f.number}`}</Text></Box>
                <RButton small variant="quiet" takesAway onClick={async () => { if (published || (await sure(`Remove “${f.caption || `File ${f.number}`}”?`, 'Remove'))) direct(() => api(`/items/${f.id}`, {method: 'DELETE'})) }}>Remove</RButton>
              </Flex>
            ))}
          </Stack>
        )
      case 'note':
        return (
          <Stack gap={2}>
            <NoteFields block={{...b, heading: shown(`note:${b.id}:heading`), text: shown(`note:${b.id}:text`)}} onChange={(patch) => setBlock(b.id, patch)} />
            {(!b.heading?.trim() || Object.values(NEW_NOTE).includes(b.heading)) && !d.next.trim() && (
              <div><RButton small data-as-next onClick={() => swapBlock(b, 'next', {next: b.text && !Object.values(NEW_NOTE).includes(b.text) ? b.text : ''})}>Make this What happens next</RButton></div>
            )}
          </Stack>
        )
      case 'pictures': {
        const mine = (b.items ?? []).flatMap((id) => allSketches.filter((i) => i.id === id))
        return (
          <Stack gap={3}>
            <SketchDrop env={env} roomId={roomId} phaseId={upd.phase_id} updateId={upd.id} sent={published} items={mine} disclaimer={disclaimer}
              onChanged={reload} onAdded={(added) => addToGroup(b.id, added)} onOrder={(ids) => Promise.resolve(setBlock(b.id, {items: ids}))} confirmLive={liveOk} />
            {mine.length > 0 && <Group label="Arrangement" choices={SETS.filter((c) => c.value !== 'dealt')} value={b.look ?? 'large'} onChange={(v) => setBlock(b.id, {look: v as BlockSpec['look']})} />}
            {mine.length === 0 && !blocks.some((x) => x.type === 'board' && !hidden.has(x.id)) && <div><RButton small data-use-board onClick={() => swapBlock(b, 'board')}>Use the mood board instead</RButton></div>}
          </Stack>
        )
      }
      case 'quote':
        return (
          <Select aria-label="Quote from the client" value={String(upd.quote_note_id ?? '')} onChange={(e) => patchRow({quote_note_id: e.currentTarget.value ? Number(e.currentTarget.value) : null})}>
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
    if (!list) return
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
      if (!published) await saveFirst()
      // sketches whose full original has not arrived are complete for the client, but Chris should know before sending
      // read afresh: a batch may be running, and the page's copy is only as new as the last stop
      const nowItems = (await api<Full>(roomUrl)).items
      const waitingOriginals = nowItems.filter((i) => !i.deleted && i.update_id === upd.id && i.kind === 'sketch' && i.originalSaved === false).length
      if (waitingOriginals && !(await sure(waitingOriginals === 1 ? COPY.upload.sendWaitingOne : COPY.upload.sendWaiting.replace('{n}', String(waitingOriginals)), COPY.upload.sendAnyway))) return
      if (published) {
        const w = waiting.get(upd.id) ?? {}
        if (Object.keys(w).length) await api(`/updates/${upd.id}`, {method: 'PATCH', json: toRow(w)})
        waiting.delete(upd.id)
        asSent.current = steps.current.undo.length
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
        /* a new text nobody wrote in would go to them as it stands: say so where it can still be stopped */
        const unwritten = blocks.some((b) => b.type === 'note' && !hidden.has(b.id) && Object.values(NEW_NOTE).some((w) => w === b.heading || w === b.text)) ? ' One text still says “Write here.” or “New text”.' : ''
        if (!(await sure(`Send Update ${upd.number} to ${to}? They see it at once.${unwritten}`, 'Send'))) return
        setUpd(await sendDraft())
        asSent.current = steps.current.undo.length
      }
      onChanged?.()
    } catch (e) { onFail(e) }
  }

  const live = full.items.filter((i) => !i.deleted)
  const allSketches = live.filter((i) => i.update_id === upd.id && i.kind === 'sketch')
  const grouped = new Set(blocks.flatMap((b) => (b.type === 'pictures' ? b.items ?? [] : [])))
  const sketches = allSketches.filter((i) => !grouped.has(i.id))
  const files = live.filter((i) => i.update_id === upd.id && i.kind === 'file')
  const loom = upd.loom_item_id == null ? null : live.find((i) => i.id === upd.loom_item_id) ?? null
  const questions = full.notes.filter((n) => n.update_id === upd.id && n.kind === 'decision' && !!n.is_question && !n.supersededBy)
  let picksOf: Pick[] = []
  try { picksOf = JSON.parse(upd.board_json || '[]') } catch { /* unreadable: nothing picked */ }
  // the few shown large are a setting on Sketches now, not a row; an empty group of pictures stays, to be filled or removed
  const hidden = new Set(blocks.filter((b) => b.type === 'media' || (b.id !== open && !fresh.includes(b.id) && !ALWAYS.includes(b.type) && b.type !== 'pictures' && isEmpty(b, me, ctx.room))).map((b) => b.id))
  const liveOk = () => sure('This update is already with the client. This change shows to them at once. Go ahead?', 'Change it now')

  const layout = layoutOf({number: upd.number, layout: d.layout})
  // the blocks that have a look to choose are exactly the ones the phone draws (sketches or board tiles, the board block, the next panel)
  const phoneBlocks = me ? phoneOrder(me as DeckUpdate, ctx!.room, me.settings, layout) : []
  const phoneIds = visibleBlockIds(phoneBlocks)
  const selSpec = phoneSel ? blocks.find((b) => b.id === phoneSel) : undefined
  const selAt = phoneSel ? phoneIds.indexOf(phoneSel) : -1
  const movePhone = (id: string, target: string, where: 'before' | 'after') => { const next = moveRelative(blocks, id, target, where); if (next !== blocks) commit({blocks: next}) }
  const selLookKind: LookKind | null = !selSpec ? null : selSpec.type === 'cover' ? 'cover' : selSpec.type === 'next' ? 'next' : selSpec.type === 'board' ? 'board' : selSpec.type === 'set' ? 'set' : null
  const looksKinds: LookKind[] = me
    ? ([...new Set(phoneOrder(me as DeckUpdate, ctx!.room, me.settings, layout).map((b) => (b.kind === 'set' && b.ref === 'board' ? 'board' : b.kind === 'set' && b.ref?.startsWith('g:') ? 'group' : b.kind)))].filter((k) => k === 'cover' || k === 'set' || k === 'board' || k === 'next') as LookKind[])
    : ['cover']
  const steer = (l: Layout) => commit({layout: l})
  const lattice = me.settings.lattice
  // an update made before running orders deals without a list: the client would not draw hand pages for it until it has one
  // (a sent update's unsent changes count: they are the list it will have once sent)
  const listSaved = !!parseBlocks(upd.blocks_json) || !!waiting.get(upd.id)?.blocks
  const at = Math.max(0, Math.min(sel, pages.length - 1))
  const cur = pages[at]
  const name = (id: string) => { const b = blocks.find((x) => x.id === id); return b ? blockLabel(b) : '' }
  const curHand = cur?.hand ? layout.hand?.[cur.hand] : undefined
  const locked = !!cur && layout.locks.includes(cur.key)
  // Try another layout: keep dealing until the page really looks different; a page with one piece may have only one way
  /** open a block's editor in the form, scroll to it and flash it */
  const focusBlock = (id: string) => {
    setOpen(id)
    showBlock(id)
  }
  const showBlock = (id: string) => {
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
    const id = (kind === 'note' && pg?.lay.find((l) => l.kind === 'note')?.block) || (kind === 'set' && pg?.type === 'page' && pg.lay.find((l) => l.kind === 'set' && l.block)?.block) || (kind === 'set' && pg?.type === 'page' && /^\d+:b\d+$/.test(pg.key) ? blocks.find((b) => b.type === 'board')?.id : null) || blocks.find((b) => b.type === type)?.id
    if (id) focusBlock(id)
  }
  /** a thumbnail dragged on desktop, or Page earlier / later on a phone: pages[from] goes before pages[to] */
  const moveCurrentPage = (from: number, to: number) => { const r = movePage(pages, from, to, blocks, layout); if (!r) return; commit({blocks: r.blocks, layout: r.layout}); setSel(to > from ? to - 1 : to) }
  /** Page earlier / later can act only when movePage would move it (the cover stays first; a page may share its blocks with the next) */
  const canMovePage = (delta: -1 | 1) => !!cur && movePage(pages, at, delta < 0 ? at - 1 : at + 2, blocks, layout) !== null
  // Add a page or a text box: the new note block and the hand page that holds it are saved together, then its words open to write
  const applyAdded = (r: Added | null, type = false) => {
    if (!r) { setAddNote(COPY.layout.noRoom); return }
    setAddNote('')
    if (type) begin.current.at = `note:${r.noteId}:heading`
    commit({blocks: r.blocks, layout: r.layout})
    setArrange(false)
    focusBlock(r.noteId)
  }
  const addPage = (i = at) => { const pg = pages[i]; if (pg) { const r = addPageAfter(pg, blocks, layout, rand); applyAdded(r); if (r) setSel(i + 1) } }
  const rowH = FORMATS[fmt].rh
  const put = (kind: 'text' | 'sketches', rect?: Rect, part?: [number, number], cell?: boolean) => {
    if (!cur) return
    const r = addElement({kind, page: cur, pages, blocks, layout, lattice, rand, rowH, rect, sketchCount: sketches.length, part, cell})
    // sketches put on the page must show: the mood board is not this update's set
    if (r && kind === 'sketches' && d.setSource === 'board') commit({blocks: r.blocks, layout: r.layout, setSource: 'items'}).then(() => focusBlock(r.noteId))
    else applyAdded(r, kind === 'text')
  }
  const choose = (c: ElementKind) => {
    const rect = chooser?.rect
    setChooser(null)
    if (c === 'page') return addPage()
    if (c === 'image') { imageRect.current = rect; imageCell.current = !!chooser?.cell; imageInput.current?.click(); return }
    put(c === 'text' ? 'text' : 'sketches', rect, undefined, chooser?.cell)
  }
  // pictures chosen for an image: they go up like any sketches, then the new ones sit in the drawn area
  const imagesUp = async (added: {id: number; number: number}[]) => {
    const f = imageFiles
    setImageFiles(null)
    await reload()
    if (f && added.length) put('sketches', f.rect, [f.before, f.before + added.length], imageCell.current)
  }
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
  const dealtHand = cur && !curHand && isDealtKey(cur.key) && cur.type === 'page'
    ? takeOver(cur, blocks, afterFor(pages, cur, blocks), lattice, pages[0]?.tiles, rowH) : null
  const arrangeOn = !armClosed && narrow && !phone && !!(curHand ?? dealtHand)
  // the box the Arrange panel has selected, kept inside the page's boxes (a block may be removed or the page may change under it)
  const armIdx = Math.min(armSel, Math.max(0, ((curHand ?? dealtHand)?.boxes.length ?? 1) - 1))
  const edit: HandEdit | null = cur && curHand ? {rowH, onDraw: (rect, at) => setChooser({at, rect, cell: at.cell}), key: cur.key, hand: curHand, blocks, lattice, name, selected: arrangeOn ? armIdx : undefined, onSelectBox: arrangeOn ? setArmSel : undefined, onChange: (h) => steer(setHandPage(layout, cur.hand!, h))}
    : cur && dealtHand ? {rowH, onDraw: (rect, at) => setChooser({at, rect, cell: at.cell}), key: cur.key, hand: dealtHand, blocks, lattice, name, selected: arrangeOn ? armIdx : undefined, onSelectBox: arrangeOn ? setArmSel : undefined, onChange: (h) => { const key = newHandKey(layout, rand); const l = setHandPage(takeOverPage(layout, key, dealtHand), key, h); commit(listSaved ? {layout: l} : {blocks, layout: l}) }}
    : null

  return (
    <Flex data-composer direction={narrow ? 'column' : 'row'} style={narrow ? {flex: '1 0 auto'} : {minHeight: '100%'}} align="stretch">
      {undoAt && createPortal(
        <span style={{display: 'flex'}}>
          <IconButton icon="undo" label="Undo" off={!canUndo} onPress={undo} data-undo="" />
          <IconButton icon="redo" label="Redo" off={!canRedo} onPress={redo} data-redo="" />
        </span>, undoAt)}
      {/* the form */}
      {/* the form scrolls on its own, so Send stays at its foot */}
      {/* On a phone only the open pane is on the page: a hidden Preview (its frames and all) left the Edit pane's top unpainted in iOS Safari. */}
      {(!narrow || pane === 'form') && (
      <Box data-form style={narrow
        // one column: the Rooms pane scrolls, so Send sticks to its edge
        ? {display: 'flex', width: '100%', flex: 'none', flexDirection: 'column', scrollPaddingBottom: 90}
        : {display: wide ? 'none' : 'flex', width: 'min(520px, 46%)', flex: 'none', overflow: 'auto', borderRight: '1px solid var(--card-border-color)', flexDirection: 'column', position: 'sticky', top: 0, maxHeight: 'calc(100vh - 150px - var(--manage, 0px))', scrollPaddingBottom: 90}}>
        <Stack gap={4} style={{flex: '1 0 auto', padding: 16}}>
          <Flex align="center" gap={2} wrap="wrap">
            {onBack && <RButton small variant="quiet" onClick={onBack}>Back to room</RButton>}
            <Text size={2} weight="semibold">Update {upd.number}</Text>
            <Box flex={1} />
            {busy && <Text size={1} muted>{busy}</Text>}
          </Flex>

          <Section title="Stage">
            <Select aria-label="Stage" value={String(upd.phase_id)} onChange={(e) => patchRow({phase_id: Number(e.currentTarget.value)})}>
              {full.phases.map((ph) => <option key={ph.id} value={ph.id}>{ph.name}</option>)}
            </Select>
          </Section>

          {/* a phone gets one tidy row per block, one open at a time; desktop keeps the full list */}
          {(() => {
            const List = narrow ? PhoneBlockList : BlockList
            return <List {...(narrow ? {startOpen: wordsFor} : {})} blocks={blocks} open={open} onOpen={setOpen} info={info} onChange={setBlocks} onAdd={(t) => { const id = addChoice(t); if (!narrow) showBlock(id); return id }} onRemove={removeBlock} hidden={hidden} inline={inline} onSelect={selectBlock}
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
            <summary data-plain style={{cursor: 'pointer', listStyle: 'none'}}><Text as="span" size={1} style={{display: 'inline'}}><b style={{fontWeight: 600}}>Setups</b> <span>start over, or keep this order for later</span></Text></summary>
            <Flex gap={2} wrap="wrap" align="center" marginTop={3}>
              <Select fontSize={1} padding={2} aria-label="Start from" value="" onChange={(e) => e.currentTarget.value && startFrom(e.currentTarget.value)} style={{maxWidth: 240}}>
                <option value="">Start over from</option>
                <option value="room">The room’s usual order</option>
                {setups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
              <RButton small disabled={!tpl} onClick={saveAsSetup}>Save as setup</RButton>
              <RButton small onClick={makeRoomOrder}>Use this layout for future updates</RButton>
            </Flex>
          </details>
        </Stack>

        {/* the footer: what sending does, always in view */}
        {!narrow && <Flex data-send align="center" gap={3} padding={3} style={{position: 'sticky', bottom: 0, flex: 'none', zIndex: 3, background: published && dirty ? COLOR.gray : '#fff', borderTop: '1px solid #1a1a1a'}}>
          <Box flex={1}>
            <Text size={1}>
              {published ? (dirty ? 'Sent. Your changes show only here until you send them.' : `Sent ${upd.date_label ?? ''}`.trim()) : 'A draft. The client can’t see it yet.'}
            </Text>
          </Box>
          {(!published || dirty) && (
            <RButton small variant="primary" onClick={publish}>{published ? 'Send changes' : 'Send to client'}</RButton>
          )}
        </Flex>}
      </Box>
      )}

      {/* the preview */}
      {(!narrow || pane === 'preview') && (
      <Box flex={1} style={{minWidth: 0, overflow: narrow ? 'visible' : 'auto', background: '#eee'}}>
        <div>
          <LayoutBar desktop={!narrow} phone={phone} format={phone ? 'phone' : fromDeckFormat(fmt)}
            onFormat={(f) => { setArmClosed(false); if (f === 'phone') setPhone(true); else { setPhone(false); setFmt(toDeckFormat(f as ScreenFormat)) } }}
            lines={lines} onLines={() => setLines(!lines)} wide={wide} onWide={() => setWide(!wide)}
            lattice={me.settings.lattice} onLattice={(v) => commit({settings: {...d.settings, lattice: v as DeckSettings['lattice']}})}
            inside={me.settings.inside} onInside={(v) => commit({settings: {...d.settings, inside: v as DeckSettings['inside']}})}
            onShuffle={() => steer(deal(layout, rand))}
            more={phone ? <PhoneLooks looks={layout.phoneLooks ?? {}} onLook={(kind, look) => steer(setPhoneLook(layout, kind, look))} browseOn={me.settings.inside === 'browse'} kinds={looksKinds} /> : undefined}
            hint={!phone && fmt === 'standard' ? COPY.layout.sameLayoutHint : undefined}
            send={wide && (!published || dirty) ? <RButton variant="primary" style={{height: 44}} onClick={publish}>{published ? 'Send changes' : 'Send to client'}</RButton> : undefined} />
        </div>
        <BrowseHint count={sketches.length} inside={me.settings.inside} onUse={() => commit({settings: {...d.settings, inside: 'browse'}})} />
        {!phone && cur && (
          <Box padding={2} style={{background: '#fff', borderBottom: narrow ? undefined : '1px solid #1a1a1a'}}>
            <PhonePageBar at={at} count={pages.length} kept={locked} hand={!!curHand} onlyOne={onlyOne === cur.key} canTry={isDealtKey(cur.key) && !curHand}
              onPrev={() => { setArmClosed(false); setArmSel(0); setAddNote(''); setSel(Math.max(0, at - 1)) }} onNext={() => { setArmClosed(false); setArmSel(0); setAddNote(''); setSel(Math.min(pages.length - 1, at + 1)) }}
              onTry={tryAnother} onKeep={() => steer(toggleLock(layout, cur.key, cur.seed))} onBack={() => curHand && cur.hand && steer(giveBackPage(layout, cur.hand))}
              media={cur.type === 'media' ? {value: me.settings.media, onChange: (v) => commit({settings: {...d.settings, media: v as DeckSettings['media']}})} : undefined}
              note={!narrow && (dealtHand || curHand) ? COPY.layout.dragNote : undefined}
              onAdd={(at) => (cur.type === 'page' ? setChooser({at}) : addPage())} addNote={addNote}
              onArrange={narrow && !arrangeOn && edit
                ? async () => { setArmSel(0); setArmClosed(false) }
                : undefined} />
            {imageFiles && <UploadPanel env={env} roomId={roomId} phaseId={upd.phase_id} updateId={upd.id} disclaimer={disclaimer} files={imageFiles.files} onDone={imagesUp} onClose={() => setImageFiles(null)} />}
          </Box>
        )}
        {chooser && <ElementChooser at={chooser.at} page={!chooser.rect} onChoose={choose} onClose={() => setChooser(null)} />}
        <input ref={imageInput} type="file" accept="image/*" multiple hidden data-image-input
          onChange={async (e) => {
            const files = [...(e.currentTarget.files ?? [])].filter((f) => f.type.startsWith('image/'))
            e.currentTarget.value = ''
            if (!files.length || (published && !(await liveOk()))) return
            setImageFiles({files, rect: imageRect.current, before: sketches.length})
          }} />
        <Box padding={2}>
        <Preview words={{source: stored, type: (at, value) => setTypedNow(value === null ? null : {at, value}), done: typedOnPage, begin: begin.current}} phoneEdit={phone ? {selected: phoneSel && phoneIds.includes(phoneSel) ? phoneSel : null, onSelect: setPhoneSel, canMove: (id) => blocks.find((b) => b.id === id)?.type !== 'cover', onMove: movePhone} : null} ctx={ctx} pages={pages} phone={phone} compact={narrow} lines={lines} lattice={lattice} blob={env.blob} roomSlug={full.room.slug} edit={phone ? null : edit} selected={at} onSelect={(i) => { setSel(i); const id = pages[i] && pageBlockIds(pages[i], blocks, layout)[0]; if (id) focusBlock(id) }} onPiece={onPiece} only={me.number} onMovePage={moveCurrentPage} onAddAfter={(i) => addPage(i)} />
        </Box>
        {phone && phoneSel && selSpec && selAt >= 0 && (
          <PhoneBlockBar stickyBottom={narrow ? 72 : 0} name={blockLabel(selSpec)} canMove={selSpec.type !== 'cover'} canUp={phoneIds.slice(0, selAt).some((id) => blocks.find((b) => b.id === id)?.type !== 'cover')} canDown={selAt < phoneIds.length - 1}
            onUp={() => movePhone(phoneSel, phoneIds[selAt - 1], 'before')} onDown={() => movePhone(phoneSel, phoneIds[selAt + 1], 'after')}
            lookKind={selLookKind} look={selLookKind ? layout.phoneLooks?.[selLookKind] : undefined} browseOn={me.settings.inside === 'browse'}
            onLook={(v) => selLookKind && steer(setPhoneLook(layout, selLookKind, v))} onWords={() => { if (narrow) { setWordsFor(phoneSel); setPane('form') } else focusBlock(phoneSel) }} onDone={() => setPhoneSel(null)} />
        )}
        {arrangeOn && edit && (
          <ArrangeSheet hand={edit.hand} blocks={blocks} lattice={lattice} name={name} selected={armIdx} onSelect={setArmSel} onChange={edit.onChange}
            canEarlier={canMovePage(-1)} canLater={canMovePage(1)} onClose={() => setArmClosed(true)}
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

      {/* outside the panes: Send is pressed from either */}
      {whoFor && (
        <LinkDialog title="Who is this for?" hint={`Update ${upd.number} goes to them, with their own link to the room.`} action="Add and send" onClose={() => { added.current = null; setWhoFor(false) }}
          onSubmit={async (name, email) => {
            try {
              // added, then the send failed: trying again sends to the person already added, not a second one
              const r = added.current?.name === name ? added.current : {...(await api<{link: string}>(`${roomUrl}/people`, {method: 'POST', json: {name, email: email || undefined}})), name}
              added.current = r
              setUpd(await sendDraft())
              asSent.current = steps.current.undo.length
              await loadFull()
              onChanged?.()
              return {name, link: r.link}
            } catch (e) { onFail(e); return null }
          }} />
      )}

      {/* On a phone the bar is at the foot of the screen in both panes: Edit | Preview, and Send. It is data-send too, as the desktop footer is. */}
      {narrow && (
        <Flex data-phone-bar data-send align="center" gap={3} style={{position: 'sticky', bottom: 0, zIndex: 4, flex: 'none', marginTop: 'auto', background: '#fff', padding: '8px 16px 14px 4px'}}>
          <Flex data-pane-tabs flex="none">
            {(['form', 'preview'] as const).map((k) => (
              <RButton key={k} aria-pressed={pane === k} onClick={() => { setWordsFor(null); setPane(k) }} style={{height: 48}}>
                {k === 'form' ? COPY.bar.edit : COPY.bar.preview}
              </RButton>
            ))}
          </Flex>
          {(!published || dirty) ? (
            <RButton variant="primary" style={{flex: 1}} onClick={publish}>{published ? COPY.bar.sendChanges : COPY.bar.send}</RButton>
          ) : (
            <Box flex={1}><span style={{fontFamily: FONT.head, fontSize: 15, lineHeight: '20px', color: '#1a1a1a'}}>{`${COPY.bar.sent} ${upd.date_label ?? ''}`.trim()}</span></Box>
          )}
        </Flex>
      )}
    </Flex>
  )
}
