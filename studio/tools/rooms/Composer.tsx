/*
  THE COMPOSER: one update, made on its own pages, drawn by the client's own
  code. Tap a piece to change it in the panel beside it (BlockPanel); words are
  typed where they are. Contents opens the whole running order on the left. A
  phone shows the pages, or the list in their place (Contents).

  A draft saves as Chris leaves each field (and at once for a click, a drag or
  a switch). A published update is already in the client's room, so changes to
  it wait, shown in the preview, until "Publish changes".

  This file holds what is on the screen. The rest is in composer/: the update
  read and written (useUpdate), the form (FormPane, blockEditor, Setups), the
  preview (PreviewPane, pageEdits) and sending (send).
*/
import {useEffect, useMemo, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {IconButton} from '../button'
import {isNarrow, useNarrow} from './narrow'
import {Box, Flex, Text} from '@sanity/ui'
import {defaultOrder, mainSet, parseBlocks, setOf, REPEATABLE, TITLE_MAX, type BlockSpec, type BlockType} from '../../../src/lib/rooms/deck/blocks'
import {composeRoom} from '../../../src/lib/rooms/deck/compose'
import {previewCtx} from '../../../src/lib/rooms/deck/fromView'
import {layoutOf, newHandKey, setHandPage} from '../../../src/lib/rooms/deck/steer'
import {withoutBlock, type Rect} from '../../../src/lib/rooms/deck/elements'
import type {DeckUpdate} from '../../../src/lib/rooms/deck/types'
import {waiting, type Fields} from './keptChanges'
import {holdIn} from './mediaOps'
import {useClient} from 'sanity'
import {CaseStudy, type Brought} from './CaseStudy'
import {casePages} from './casePictures'
import {ownUploads, startJob, useJobAt, type Added as Uploaded, type Job} from './uploadJob'
import {LABEL_MAX, type LabelKey} from '../../../src/lib/rooms/deckData'
import type {WordsAt} from './previewWords'
import {ALWAYS, isEmpty, newBlock, summary, withSketchesBlock} from './blocksUi'
import {DEFAULT_DISCLAIMER} from '../../lib/roomsWatermark'
import type {Env} from './composer/types'
import {useUpdate} from './composer/useUpdate'
import {blockEditor} from './composer/blockEditor'
import {pageEdits, type Chosen, rand} from './composer/pageEdits'
import {sending, useWhoFor, PhoneSendBar, SendFooter, WhoFor} from './composer/send'
import {BlockWording} from './BlockWording'
import {BlockPanel} from './composer/BlockPanel'
import {FormPane} from './composer/FormPane'
import {PreviewPane} from './composer/PreviewPane'

export type {Env} from './composer/types'

const CONTENTS = 'rooms-contents'

export function Composer({env, roomId, updateId, clientState, onBack, onChanged}: {env: Env; roomId: number; updateId: number; /** the contract and payment as they stand: a change in People redraws the preview */ clientState?: string; onBack?: () => void; onChanged?: () => void}) {
  const {api, onFail} = env
  const begin = useRef<{at: `note:${string}:heading` | null}>({at: null}) // the text just added, to type in
  const [addNote, setAddNote] = useState('') // why the last add did nothing
  const [chooser, setChooser] = useState<Chosen | null>(null) // what to put in a drawn area, or from the plus
  const imagePlace = {roomId, updateId, slot: 'image'} as const
  const imageUp = useJobAt(imagePlace) // pictures going up to become an image on the page
  const imageInput = useRef<HTMLInputElement>(null)
  const imageRect = useRef<Rect | undefined>(undefined)
  const imageCell = useRef(false)
  /** words as they are being typed on the preview: the panel shows them too */
  const [typedNow, setTypedNow] = useState<{at: WordsAt; value: string} | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [bringing, setBringing] = useState(false) // a case study is being chosen
  const canRead = typeof useClient({apiVersion: '2024-01-01'}).config === 'function' // not on the standalone page
  /** a block just brought in with Add: shown even while it is still empty */
  const [fresh, setFresh] = useState<string[]>([]) // blocks brought in here: they stay in the list while they are empty
  const narrow = useNarrow()
  // a phone opens on the phone preview: the desktop deck would be a postage stamp
  const [phone, setPhone] = useState(isNarrow)
  /** the shape the desktop deck is drawn in: 'wide' is 16:9, 'standard' is 3:2 (taller rows); hand edits are made on 16:9 */
  const [fmt, setFmt] = useState<'wide' | 'standard'>('wide')
  const [lines, setLines] = useState(false)
  const [picks, setPicks] = useState(0)
  const [sel, setSel] = useState(0)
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
  // the list of everything in the update (beside the pages; on a phone, in their place): closed until asked for, then as Chris left it
  const [contentsOpen, setContentsOpen] = useState(() => { try { return localStorage.getItem(CONTENTS) === '1' } catch { return false } })
  const setContents = (on: boolean) => { setContentsOpen(on); setOpen(null); try { localStorage.setItem(CONTENTS, on ? '1' : '') } catch { /* not kept */ } }
  const contents = contentsOpen
  const who = useWhoFor()
  const [disclaimer, setDisclaimer] = useState(DEFAULT_DISCLAIMER)
  useEffect(() => void api<{value: string | null}>('/settings/disclaimer').then((r) => r.value && setDisclaimer(r.value)).catch(() => {}), [api])

  const u = useUpdate({env, roomId, updateId, clientState})
  const {full, upd, view, d, dRef, tpl, saved, setSaved, commit, direct, reload, undo, redo, canUndo, canRedo} = u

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

  // uploads run on when their panel is off the screen (uploadJob.ts); this update takes what they brought
  const takeUpload = useRef<(job: Job, added: Uploaded) => unknown>(() => {})
  const loaded = !!(full && upd && d && view && ctx && me)
  useEffect(() => (loaded ? ownUploads(roomId, updateId, (job, added) => takeUpload.current(job, added)) : undefined), [loaded, roomId, updateId])

  if (!full || !upd || !d || !view || !ctx || !me) return <Box padding={4}><Text size={1} muted>Loading</Text></Box>
  // read and there: what the parts below are handed
  const loadedUpdate = {...u, full, upd, d}

  const blocks = d.blocks
  const setBlocks = (next: BlockSpec[]) => commit({blocks: next})
  const setBlock = (id: string, patch: Partial<BlockSpec>) => setBlocks(blocks.map((b) => (b.id === id ? {...b, ...patch} : b)))
  const published = upd.status === 'published'
  const info = (b: BlockSpec) => ({summary: summary(b, me, ctx.room), empty: isEmpty(b, me, ctx.room) && !(b.type === 'words' && typedNow?.at === 'words' && typedNow.value.trim())})

  /** a new block, after another when it is added on a page */
  const addBlock = (type: BlockType, after: string | null = null): string => {
    if ((type as string) === 'case') { setBringing(true); return '' }
    // a block already in the order but with nothing to show is brought into the list, not added twice
    const there = blocks.find((x) => x.type === type && (!REPEATABLE.includes(type) || (type === 'set' && isEmpty(x, me, ctx.room))))
    const made = there ?? newBlock(blocks, type)
    const b = !there && type === 'set' && ctx.room.isDeck ? {...made, numbers: false as const} : made
    const rest = blocks.filter((x) => x !== there)
    const at = after === null || after === b.id ? -1 : rest.findIndex((x) => x.id === after)
    if (at >= 0) setBlocks([...rest.slice(0, at + 1), b, ...rest.slice(at + 1)])
    else if (!there) setBlocks([...blocks, b])
    setFresh((f) => [...f, b.id])
    return b.id
  }
  // Sketches dropped in must show on the page with nothing more to do: bring in a Sketches block if the order has none,
  // and turn off "the mood board is this update's set" (it hides the sketches)
  const sketchesOnPage = async () => {
    const patch: Partial<Fields> = {}
    if (!mainSet(blocks)) patch.blocks = withSketchesBlock(blocks)
    if (d.setSource === 'board') patch.setSource = 'items'
    if (Object.keys(patch).length) await commit(patch)
  }
  /** An empty Media becomes the video or the mood board, in its place. The order may hold one with nothing in it: that is the one */
  const become = (b: BlockSpec, type: 'board' | 'video') => {
    const it: BlockSpec = blocks.find((x) => x.type === type) ?? {id: b.id, type}
    setBlocks(blocks.filter((x) => x !== it).map((x) => (x.id === b.id ? it : x)))
    setFresh((f) => [...f, it.id])
    if (!contents) setOpen(it.id) // in the list its picker is on show already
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
  const questionOf = (at: WordsAt) => full.notes.find((n) => n.id === Number(at.split(':')[1]))
  const fileOf = (at: WordsAt) => full.items.find((i) => !i.deleted && i.kind === 'file' && i.number === Number(at.split(':')[1]))
  const stored = (at: WordsAt, f: Fields = dRef.current!): string => {
    if (at === 'words' || at === 'next') return f[at]
    const [kind, id, key] = at.split(':')
    if (kind === 'question') return questionOf(at)?.body ?? ''
    if (kind === 'file') { const x = fileOf(at); return x ? x.caption || String(x.number) : '' }
    const b = f.blocks.find((x) => x.id === id)
    if (kind === 'title') return b?.heading ?? ''
    if (kind === 'word') return b?.words?.[key as LabelKey] ?? ''
    return b?.[key as 'heading' | 'text'] ?? ''
  }
  const shown = (at: WordsAt) => (typedNow?.at === at ? typedNow.value : stored(at, d))
  /** a question's words can change until it is sent or answered */
  const editable = (at: WordsAt) => !at.startsWith('question:') || (upd.status !== 'published' && !questionOf(at)?.answer)
  const typedOnPage = (at: WordsAt, value: string) => {
    if (value === stored(at)) return
    if (at === 'words' || at === 'next') return void commit({[at]: value})
    const [kind, id, key] = at.split(':')
    // a question and a file are not part of the update's own fields: they change at once, and emptied they stay as they were
    if (kind === 'question') { const q = questionOf(at); return void (q && value.trim() && direct(() => api(`/notes/${q.id}`, {method: 'PATCH', json: {body: value}}))) }
    if (kind === 'file') { const x = fileOf(at); return void (x && value.trim() && direct(() => api(`/items/${x.id}`, {method: 'PATCH', json: {caption: value}}))) }
    const change = (b: BlockSpec): BlockSpec => {
      if (kind === 'title') { const {heading: _h, ...rest} = b; return value.trim() ? {...rest, heading: value.trim().slice(0, TITLE_MAX)} : rest }
      if (kind === 'word') {
        const {words: was, ...rest} = b
        const words = {...was}
        const typed = value.trim().slice(0, LABEL_MAX)
        if (typed) words[key as LabelKey] = typed
        else delete words[key as LabelKey]
        return Object.keys(words).length ? {...rest, words} : rest
      }
      return {...b, [key]: value}
    }
    void commit({blocks: dRef.current!.blocks.map((b) => (b.id === id ? change(b) : b))})
  }

  const live = full.items.filter((i) => !i.deleted)
  const sketches = live.filter((i) => i.update_id === upd.id && i.kind === 'sketch')
  /** the ones in the first Media: a part of it on a page is counted among these */
  const mainSketches = sketches.filter((i) => !blocks.some((b) => b.items && setOf(blocks, i.number)?.id === b.id))
  const files = live.filter((i) => i.update_id === upd.id && i.kind === 'file')
  const loom = upd.loom_item_id == null ? null : live.find((i) => i.id === upd.loom_item_id) ?? null
  const questions = full.notes.filter((n) => n.update_id === upd.id && n.kind === 'decision' && !!n.is_question && !n.supersededBy)
  const picksOf = u.wanted ?? u.savedPicks(upd)
  const hidden = new Set(blocks.filter((b) => b.id !== open && !fresh.includes(b.id) && !ALWAYS.includes(b.type) && isEmpty(b, me, ctx.room)).map((b) => b.id))

  const layout = layoutOf({number: upd.number, layout: d.layout})
  // an update made before running orders deals without a list: the client would not draw hand pages for it until it has one
  // (a sent update's unsent changes count: they are the list it will have once sent)
  const listSaved = !!parseBlocks(upd.blocks_json) || !!waiting.get(upd.id)?.blocks
  const pe = pageEdits({phoneSel, blocks, layout, pages, ctx, me, d, fmt, sel, listSaved, sketchCount: mainSketches.length, narrow, phone, armClosed, armSel, chooser, commit, reload, begin, imageRect, imageCell, imageInput, setSel, setOpen, setAddNote, setArrange, setArmSel, setChooser, setOnlyOne, addBlock, contents})
  // what an upload brought: the image drawn on a page goes there; anything else must show among the sketches
  const sendWhere = async (id: string, numbers: number[]) => {
    const sent = parseBlocks(upd.blocks_json) ?? parseBlocks(full.room.order_json) ?? defaultOrder(full.room.status === 'closed' ? 'closed' : 'active')
    const next = holdIn(sent, dRef.current!.blocks, id, numbers)
    waiting.sending(upd.id, {blocks: next}) // so what waits is not taken for older than this
    await api(`/updates/${upd.id}`, {method: 'PATCH', json: {blocks_json: JSON.stringify(next)}})
  }
  takeUpload.current = async (job, added) => {
    if (job.meta) return pe.imagesUp(job, added)
    const into = job.into ? dRef.current!.blocks.find((b) => b.id === job.into) : undefined
    if (into) {
      // theirs before they are read back, so they never show in the first Media on the way
      const items = [...new Set([...(into.items ?? []), ...added.map((a) => a.number)])]
      if (!added.length) return reload()
      await commit({blocks: dRef.current!.blocks.map((b) => (b.id === into.id ? {...b, items} : b))})
      // the pictures of a sent update show to the client at once, so where they stand must too; the rest still waits
      if (upd.status === 'published') await sendWhere(into.id, added.map((a) => a.number)).catch(onFail)
      return reload()
    }
    await reload()
    if (added.length) await sketchesOnPage()
  }
  const inline = blockEditor({env, roomId, u: loadedUpdate, shown, setBlock, disclaimer, loom, sketches, files, questions, picksOf, become, free: (type) => !blocks.some((b) => b.type === type && !hidden.has(b.id))})
  const body = (b: BlockSpec) => <BlockWording block={b} saved={saved} onBlock={(nb) => setBlocks(blocks.map((x) => (x.id === b.id ? nb : x)))} onSaveSuggestion={saveSuggestion} />
  const tapped = !contents && open ? blocks.find((b) => b.id === open) : undefined
  const publish = sending({env, u: loadedUpdate, blocks, hidden, who, onChanged})
  const deck = !!loadedUpdate.full.room.deck
  const study = deck && canRead
  /* a case study: a Text with its name and summary, then a Media of its own that the pictures go up into */
  const bringStudy = ({name, words, files}: Brought) => {
    const note = {...newBlock(blocks, 'note'), heading: name, text: words}
    const media: BlockSpec = {id: newBlock([...blocks, note], 'set').id, type: 'set', items: [], numbers: false}
    // their pages are made by hand from the start; a layout holds 12 of those, and past that the dealer lays them out
    let layout = layoutOf({number: loadedUpdate.upd.number, layout: loadedUpdate.d.layout})
    const made = casePages(note.id, media.id, files.length)
    if (Object.keys(layout.hand ?? {}).length + made.length <= 12) for (const page of made) layout = setHandPage(layout, newHandKey(layout, rand), page)
    commit({blocks: [...blocks, note, media], layout})
    setFresh((f) => [...f, note.id, media.id])
    setBringing(false)
    setContents(true)
    setOpen(media.id)
    void startJob({roomId, updateId, slot: 'sketches', into: media.id, env, phaseId: loadedUpdate.upd.phase_id, disclaimer, files, plain: true}).start(disclaimer)
  }
  const bar = {published, dirty: u.dirty, date: upd.date_label, publish, deck}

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
      {contents && (
      <FormPane study={study} env={env} u={loadedUpdate} narrow={narrow} blocks={blocks} open={open} setOpen={setOpen} info={info} addBlock={addBlock} showBlock={pe.showBlock} removeBlock={removeBlock}
        hidden={hidden} inline={inline} body={body} selectBlock={pe.selectBlock} picks={picks} setPicks={setPicks} onBack={onBack} footer={!narrow && !deck && <SendFooter {...bar} />} />
      )}

      {/* the preview */}
      {(!narrow || !contents) && (
      <PreviewPane study={study} env={env} u={loadedUpdate} pe={pe} blocks={blocks} layout={layout} pages={pages} ctx={ctx} me={me} sketches={mainSketches} disclaimer={disclaimer}
        narrow={narrow} phone={phone} setPhone={setPhone} fmt={fmt} setFmt={setFmt} lines={lines} setLines={setLines} contents={contents} setContents={setContents} hidden={hidden} onBack={onBack} onlyOne={onlyOne} addNote={addNote} chooser={chooser}
        imagePlace={imagePlace} imageUp={imageUp} imageInput={imageInput} imageRect={imageRect} imageCell={imageCell} begin={begin} stored={stored} editable={editable} setTyped={setTypedNow} typedOnPage={typedOnPage}
        phoneSel={phoneSel} setPhoneSel={setPhoneSel} setSel={setSel} setArmClosed={setArmClosed} setArmSel={setArmSel} setAddNote={setAddNote} setChooser={setChooser}
        publish={publish} />
      )}

      {tapped && <BlockPanel key={tapped.id} sheet={narrow} block={tapped} busy={u.busy} inline={inline} body={body} onOwn={(on) => setBlock(tapped.id, {own: on || undefined})} onRemove={() => removeBlock(tapped)} onClose={() => setOpen(null)} />}

      {/* outside the panes: Send is pressed from the pages and from the list */}
      {bringing && <CaseStudy onAdd={bringStudy} onClose={() => setBringing(false)} />}
      {who.whoFor && <WhoFor env={env} u={loadedUpdate} who={who} onChanged={onChanged} />}

      {narrow && <PhoneSendBar {...bar} contents={contents} onContents={() => setContents(!contents)} onAdd={phone && !contents ? (at) => setChooser({at, bar: true}) : undefined} />}
    </Flex>
  )
}
