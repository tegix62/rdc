/*
  The preview side: the layout bar, the page's own bar, the pages as the client's code draws them, and the controls
  under them for the phone layout and for arranging by hand.
*/
import type {MutableRefObject} from 'react'
import {Box} from '@sanity/ui'
import type {BlockSpec} from '../../../../src/lib/rooms/deck/blocks'
import {fromDeckFormat, toDeckFormat, type ScreenFormat} from '../../../../src/lib/layout/formats'
import type {previewCtx} from '../../../../src/lib/rooms/deck/fromView'
import {deal, giveBackPage, isDealtKey, setHandPage, setPhoneLook, toggleLock} from '../../../../src/lib/rooms/deck/steer'
import {pageBlockIds} from '../../../../src/lib/rooms/deck/movePage'
import {phoneOrder} from '../../../../src/lib/rooms/deck/phone'
import type {Rect} from '../../../../src/lib/rooms/deck/elements'
import type {DeckUpdate, Page} from '../../../../src/lib/rooms/deck/types'
import type {DeckSettings, Layout} from '../../../../src/lib/rooms/deckData'
import {RButton} from '../../button'
import {COPY} from '../ui/copy'
import {LayoutBar} from '../LayoutBar'
import {PhoneLooks, type LookKind} from '../PhoneLooks'
import {BrowseHint} from '../BrowseHint'
import {PhonePageBar} from '../PhonePageBar'
import {PhoneBlockBar} from '../PhoneBlockBar'
import {ElementChooser} from '../ElementChooser'
import {UploadPanel} from '../UploadPanel'
import {Preview} from '../Preview'
import type {WordsAt} from '../previewWords'
import {ArrangeSheet} from '../ArrangeSheet'
import {HandEditor, blockLabel} from '../HandEditor'
import {moveRelative, visibleBlockIds} from '../phoneEdit'
import {startJob, type Job} from '../uploadJob'
import type {Env} from './types'
import type {Update} from './useUpdate'
import {rand, type Chosen, type pageEdits} from './pageEdits'

export function PreviewPane({env, u, pe, blocks, layout, pages, ctx, me, sketches, disclaimer, narrow, phone, setPhone, fmt, setFmt, lines, setLines, wide, setWide, onlyOne, addNote, chooser, imagePlace, imageUp, imageInput, imageRect, imageCell, begin, stored, editable, setTyped, typedOnPage, phoneSel, setPhoneSel, setSel, setArmClosed, setArmSel, setAddNote, setChooser, onWordsInForm, publish}: {
  env: Env
  u: Update & {full: NonNullable<Update['full']>; upd: NonNullable<Update['upd']>; d: NonNullable<Update['d']>}
  pe: ReturnType<typeof pageEdits>
  blocks: BlockSpec[]; layout: Layout; pages: Page[]
  ctx: ReturnType<typeof previewCtx>; me: ReturnType<typeof previewCtx>['updates'][number]
  sketches: {id: number}[]; disclaimer: string
  narrow: boolean; phone: boolean; setPhone: (v: boolean) => void; fmt: 'wide' | 'standard'; setFmt: (v: 'wide' | 'standard') => void
  lines: boolean; setLines: (v: boolean) => void; wide: boolean; setWide: (v: boolean) => void
  onlyOne: string | null; addNote: string; chooser: Chosen | null
  imagePlace: {roomId: number; updateId: number; slot: 'image'}; imageUp: Job | null
  imageInput: MutableRefObject<HTMLInputElement | null>; imageRect: MutableRefObject<Rect | undefined>; imageCell: MutableRefObject<boolean>
  begin: MutableRefObject<{at: `note:${string}:heading` | null}>
  stored: (at: WordsAt) => string; editable: (at: WordsAt) => boolean; setTyped: (t: {at: WordsAt; value: string} | null) => void; typedOnPage: (at: WordsAt, value: string) => void
  phoneSel: string | null; setPhoneSel: (id: string | null) => void
  setSel: (i: number) => void; setArmClosed: (v: boolean) => void; setArmSel: (i: number) => void; setAddNote: (v: string) => void; setChooser: (c: Chosen | null) => void
  onWordsInForm: (block: string) => void; publish: () => unknown
}) {
  const {full, upd, d, commit, dirty, liveOk} = u
  const {ask} = env
  const published = upd.status === 'published'
  const {steer, lattice, at, cur, name, curHand, locked, focusBlock, onPiece, moveCurrentPage, canMovePage, addPage, choose, tryAnother, dealtHand, arrangeOn, armIdx, edit} = pe
  // the blocks that have a look to choose are exactly the ones the phone draws (sketches or board tiles, the board block, the next panel)
  const phoneBlocks = me ? phoneOrder(me as DeckUpdate, ctx!.room, me.settings, layout) : []
  const phoneIds = visibleBlockIds(phoneBlocks)
  const selSpec = phoneSel ? blocks.find((b) => b.id === phoneSel) : undefined
  const selAt = phoneSel ? phoneIds.indexOf(phoneSel) : -1
  const movePhone = (id: string, target: string, where: 'before' | 'after') => { const next = moveRelative(blocks, id, target, where); if (next !== blocks) commit({blocks: next}) }
  const selLookKind: LookKind | null = !selSpec ? null : selSpec.type === 'cover' ? 'cover' : selSpec.type === 'next' ? 'next' : selSpec.type === 'board' ? 'board' : selSpec.type === 'set' ? 'set' : null
  const looksKinds: LookKind[] = me
    ? ([...new Set(phoneOrder(me as DeckUpdate, ctx!.room, me.settings, layout).map((b) => (b.kind === 'set' && b.ref === 'board' ? 'board' : b.kind)))].filter((k) => k === 'cover' || k === 'set' || k === 'board' || k === 'next') as LookKind[])
    : ['cover']
  return (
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
          {imageUp && <UploadPanel key={imageUp.id} job={imageUp} disclaimer={disclaimer} />}
        </Box>
      )}
      {chooser && <ElementChooser at={chooser.at} page={!chooser.rect} onChoose={choose} onClose={() => setChooser(null)} />}
      <input ref={imageInput} type="file" accept="image/*" multiple hidden data-image-input
        onChange={async (e) => {
          const files = [...(e.currentTarget.files ?? [])].filter((f) => f.type.startsWith('image/'))
          e.currentTarget.value = ''
          if (!files.length || (published && !(await liveOk())) || (imageUp && !imageUp.over() && imageUp.state().phase !== 'preflight')) return
          startJob({...imagePlace, env, phaseId: upd.phase_id, disclaimer, files, meta: {page: cur?.key, rect: imageRect.current, cell: imageCell.current, before: sketches.length}})
        }} />
      {/* a tap beside the phone's preview puts the picked block down, as one in it off any block does */}
      <Box padding={2} onClick={(e) => { if (phone && e.target === e.currentTarget) setPhoneSel(null) }}>
      <Preview words={{source: stored, type: (at, value) => setTyped(value === null ? null : {at, value}), done: typedOnPage, editable, begin: begin.current}} phoneEdit={phone ? {selected: phoneSel && phoneIds.includes(phoneSel) ? phoneSel : null, onSelect: setPhoneSel, canMove: (id) => blocks.find((b) => b.id === id)?.type !== 'cover', onMove: movePhone} : null} ctx={ctx} pages={pages} phone={phone} compact={narrow} lines={lines} lattice={lattice} blob={env.blob} roomSlug={full.room.slug} edit={phone ? null : edit} selected={at} onSelect={(i) => { setSel(i); const id = pages[i] && pageBlockIds(pages[i], blocks, layout)[0]; if (id) focusBlock(id) }} onPiece={onPiece} only={me.number} onMovePage={moveCurrentPage} onAddAfter={(i) => addPage(i)} />
      </Box>
      {phone && phoneSel && selSpec && selAt >= 0 && (
        <PhoneBlockBar key={phoneSel} foot={narrow} name={blockLabel(selSpec)} canMove={selSpec.type !== 'cover'} canUp={phoneIds.slice(0, selAt).some((id) => blocks.find((b) => b.id === id)?.type !== 'cover')} canDown={selAt < phoneIds.length - 1}
          onUp={() => movePhone(phoneSel, phoneIds[selAt - 1], 'before')} onDown={() => movePhone(phoneSel, phoneIds[selAt + 1], 'after')}
          lookKind={selLookKind} look={selLookKind ? layout.phoneLooks?.[selLookKind] : undefined} browseOn={me.settings.inside === 'browse'}
          onLook={(v) => selLookKind && steer(setPhoneLook(layout, selLookKind, v))} onWords={() => { if (narrow) onWordsInForm(phoneSel); else focusBlock(phoneSel) }} />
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
  )
}
