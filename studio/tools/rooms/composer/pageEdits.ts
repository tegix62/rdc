/*
  What can be done to the pages in the preview: show a block's page, add a page, a text or pictures, move a page, try
  another layout, and edit by hand. Worked out afresh on each drawing from the pages as they are.
*/
import type {MutableRefObject} from 'react'
import type {BlockSpec, BlockType} from '../../../../src/lib/rooms/deck/blocks'
import {tryAnother as dealAnother} from '../../../../src/lib/layout/tryAnother'
import {compose} from '../../../../src/lib/rooms/deck/compose'
import type {previewCtx} from '../../../../src/lib/rooms/deck/fromView'
import {afterFor, takeOver} from '../../../../src/lib/rooms/deck/hand'
import {renderPages} from '../../../../src/lib/rooms/deck/render'
import {isDealtKey, newHandKey, reshape, setHandPage, takeOverPage} from '../../../../src/lib/rooms/deck/steer'
import {movePage, pageBlockIds} from '../../../../src/lib/rooms/deck/movePage'
import type {Layout} from '../../../../src/lib/rooms/deckData'
import {addElement, addPageAfter, anchorOf, type Added, type Rect} from '../../../../src/lib/rooms/deck/elements'
import {rowsOf} from '../../../../src/lib/rooms/deck/grid'
import type {Page} from '../../../../src/lib/rooms/deck/types'
import type {ElementKind} from '../ElementChooser'
import type {HandEdit} from '../Preview'
import {blockLabel} from '../HandEditor'
import type {Job, Added as Uploaded, ImageMeta} from '../uploadJob'
import {COPY} from '../ui/copy'
import type {Fields} from '../keptChanges'

export const rand = () => crypto.getRandomValues(new Uint32Array(1))[0]

export type Chosen = {/** opened from the phone's bar, not on a page */ bar?: boolean; at: {left: number; top: number}; rect?: Rect; cell?: boolean}

export function pageEdits({phoneSel, blocks, layout, pages, ctx, me, d, fmt, sel, listSaved, sketchCount, narrow, phone, armClosed, armSel, chooser, commit, reload, begin, imageRect, imageCell, imageInput, setSel, setOpen, setAddNote, setArrange, setArmSel, setChooser, setOnlyOne, addBlock, contents}: {
  blocks: BlockSpec[]; layout: Layout; pages: Page[]
  ctx: NonNullable<ReturnType<typeof previewCtx> | null>; me: NonNullable<ReturnType<typeof previewCtx>>['updates'][number]
  d: Fields; fmt: 'wide' | 'standard'; sel: number
  /** the client draws hand pages only for an update with a running order saved */
  phoneSel: string | null; listSaved: boolean; sketchCount: number; narrow: boolean; phone: boolean; armClosed: boolean; armSel: number; chooser: Chosen | null
  commit: (patch: Partial<Fields>) => Promise<unknown>; reload: () => Promise<unknown>
  begin: MutableRefObject<{at: `note:${string}:heading` | null}>
  imageRect: MutableRefObject<Rect | undefined>; imageCell: MutableRefObject<boolean>; imageInput: MutableRefObject<HTMLInputElement | null>
  setSel: (i: number) => void; setOpen: (id: string | null) => void; setAddNote: (note: string) => void; setArrange: (open: boolean) => void
  setArmSel: (i: number) => void; setChooser: (c: Chosen | null) => void; setOnlyOne: (key: string | null) => void
  /** a new block after this one (null: at the end) */
  addBlock: (type: BlockType, after: string | null) => string
  /** the list of everything in the update is on the screen */
  contents: boolean
}) {
  const steer = (l: Layout) => commit({layout: l})
  const lattice = me.settings.lattice
  const at = Math.max(0, Math.min(sel, pages.length - 1))
  const cur = pages[at]
  const name = (id: string) => { const b = blocks.find((x) => x.id === id); return b ? blockLabel(b, blocks) : '' }
  const curHand = cur?.hand ? layout.hand?.[cur.hand] : undefined
  const locked = !!cur && layout.locks.includes(cur.key)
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
    if (narrow && arrangeOn) return // a finger on a phone is moving boxes: its Edit button opens the settings
    if (blockId) return focusBlock(blockId)
    const pg = pages.find((p) => p.key === key)
    const own = kind === 'set' && pg?.lay.find((l) => l.kind === 'set')?.block // a Media past the first
    if (own) return focusBlock(own)
    const type = kind === 'cover-words' ? 'cover' : kind === 'decisions' ? 'questions' : kind
    const id = (kind === 'note' && pg?.lay.find((l) => l.kind === 'note')?.block) || (kind === 'set' && pg?.type === 'page' && /^\d+:b\d+$/.test(pg.key) ? blocks.find((b) => b.type === 'board')?.id : null) || blocks.find((b) => b.type === type)?.id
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
    // it is typed in, or seen, where it is: the panel is not needed for it
    if (contents) focusBlock(r.noteId)
    else setOpen(null)
  }
  const addPage = (i = at) => { const pg = pages[i]; if (pg) { const r = addPageAfter(pg, blocks, layout, rand); applyAdded(r); if (r) setSel(i + 1) } }
  const {rh: rowH, top} = rowsOf(fmt, ctx.room.isDeck)
  const put = (kind: 'text' | 'sketches', rect?: Rect, part?: [number, number], cell?: boolean, on = cur) => {
    if (!on) return
    const r = addElement({kind, page: on, pages, blocks, layout, lattice, rand, rowH, rect, sketchCount, part, cell})
    // sketches put on the page must show: the mood board is not this update's set
    if (r && kind === 'sketches' && d.setSource === 'board') commit({blocks: r.blocks, layout: r.layout, setSource: 'items'}).then(() => focusBlock(r.noteId))
    else applyAdded(r, kind === 'text')
  }
  const choose = (c: ElementKind | BlockType) => {
    const rect = chooser?.rect
    setChooser(null)
    if ((c as string) === 'case') return void addBlock(c as BlockType, null) // it asks which one first (CaseStudy.tsx)
    // the plus of the phone's own view: after the block that is picked, or at the end
    if (chooser?.bar) return c === 'newpage' ? addPage() : focusBlock(addBlock(c as BlockType, phoneSel))
    // from the plus: words go in a box on this page (a new one after the cover and the like), a page after it, anything else after what is on it
    if (c === 'newpage' || (c === 'note' && cur?.type !== 'page')) return addPage()
    if (c === 'note') return put('text')
    if (c !== 'text' && c !== 'image' && c !== 'sketches') return focusBlock(addBlock(c, cur ? anchorOf(cur, blocks, layout) ?? pageBlockIds(cur, blocks, layout).at(-1) ?? null : null))
    if (c === 'image') { imageRect.current = rect; imageCell.current = !!chooser?.cell; imageInput.current?.click(); return }
    put(c === 'text' ? 'text' : 'sketches', rect, undefined, chooser?.cell)
  }
  // pictures chosen for an image: they go up like any sketches, then the new ones sit in the drawn area
  const imagesUp = async (job: Job, added: Uploaded) => {
    const f = job.meta as ImageMeta
    job.close()
    await reload()
    if (added.length) put('sketches', f.rect, [f.before, f.before + added.length], f.cell, pages.find((p) => p.key === f.page) ?? cur)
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
    ? takeOver(cur, blocks, afterFor(pages, cur, blocks), lattice, pages[0]?.tiles, rowH, pages[0]?.sets) : null
  const arrangeOn = !armClosed && narrow && !phone && !!(curHand ?? dealtHand)
  // the box the Arrange panel has selected, kept inside the page's boxes (a block may be removed or the page may change under it)
  const armIdx = Math.min(armSel, Math.max(0, ((curHand ?? dealtHand)?.boxes.length ?? 1) - 1))
  const edit: HandEdit | null = cur && curHand ? {rowH, top, onDraw: (rect, at) => setChooser({at, rect, cell: at.cell}), key: cur.key, hand: curHand, blocks, lattice, name, selected: arrangeOn ? armIdx : undefined, onSelectBox: arrangeOn ? setArmSel : undefined, onChange: (h) => steer(setHandPage(layout, cur.hand!, h))}
    : cur && dealtHand ? {rowH, top, onDraw: (rect, at) => setChooser({at, rect, cell: at.cell}), key: cur.key, hand: dealtHand, blocks, lattice, name, selected: arrangeOn ? armIdx : undefined, onSelectBox: arrangeOn ? setArmSel : undefined, onChange: (h) => { const key = newHandKey(layout, rand); const l = setHandPage(takeOverPage(layout, key, dealtHand), key, h); commit(listSaved ? {layout: l} : {blocks, layout: l}) }}
    : null

  return {steer, lattice, at, cur, name, curHand, locked, focusBlock, showBlock, selectBlock, onPiece, moveCurrentPage, canMovePage, addPage, choose, imagesUp, tryAnother, dealtHand, arrangeOn, armIdx, edit}
}
