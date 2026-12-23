/*
  The running order on a phone (board 3 of docs/superpowers/specs/rooms-ux-mockups): one tidy row per block, ONE open
  at a time. A closed row is its name and what it holds; the open row shows its own editor and its controls (Starts a
  new page, up, down, Wording, Remove). Remove takes two taps: the first arms it in alert red and it disarms itself
  after 4 seconds, when another row opens, or when this list goes away. Plain elements only (no Sanity UI text
  fields), every word from ui/copy.ts. The desktop list is BlockList; Composer picks one by useNarrow().
*/
import {useEffect, useRef, useState} from 'react'
import {REPEATABLE} from '../../../src/lib/rooms/deck/blocks'
import type {Props} from './BlockList'
import {ADDABLE, BLOCK_NAME, moveBlock as moveTo} from './blocksUi'
import {COPY} from './ui/copy'
import {Icon} from '../icons'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from '../look'

const ARMED_MS = 4000
const DOUBLE_TAP_MS = 400

export function PhoneBlockList({startOpen = null, blocks, open: wordingOpen, onOpen: setWordingOpen, info, onChange, onAdd, onRemove, inline, onSelect, body, hidden = new Set()}: Props & {startOpen?: string | null}) {
  const [row, setRow] = useState<string | null>(startOpen)
  const [armed, setArmed] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  // when the second tap of a Remove came: a tap right after arming is a double tap, not a decision
  const armedAt = useRef(0)

  // coming from Words on the Layout tray: bring that row into view
  useEffect(() => {
    if (!startOpen) return
    const t = setTimeout(() => document.querySelector<HTMLElement>(`[data-block-id="${startOpen}"]`)?.scrollIntoView({block: 'start'}), 50)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(null), ARMED_MS)
    return () => clearTimeout(t)
  }, [armed])

  const toggle = (id: string) => {
    setArmed(null)
    setWordingOpen(null)
    setRow(row === id ? null : id)
    if (row !== id) onSelect?.(id)
  }

  return (
    <div data-phone-blocks style={{display: 'flex', flexDirection: 'column', gap: 6}}>
      <style>{R_CSS}</style>
      {blocks.map((b, i) => {
        if (hidden.has(b.id)) return null
        const {summary, empty} = info(b)
        const isOpen = row === b.id
        const cover = b.type === 'cover'
        const prevShown = [...blocks.slice(0, i)].reverse().find((x) => !hidden.has(x.id))
        const nextShown = blocks.slice(i + 1).find((x) => !hidden.has(x.id))
        const wordingShown = wordingOpen === b.id
        return (
          <div key={b.id} data-block data-block-id={b.id} data-type={b.type} {...(isOpen ? {'data-row-open': ''} : {})}
            style={{background: isOpen ? COLOR.white : COLOR.gray, border: `1px solid ${isOpen ? COLOR.ink : COLOR.gray}`, borderRadius: 0}}>
            <button type="button" data-rfocus data-row-head aria-expanded={isOpen} onClick={() => toggle(b.id)}
              style={{all: 'unset', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 48, padding: '8px 12px', cursor: 'pointer'}}>
              <span style={{flex: 'none', width: 84, fontFamily: FONT.head, fontSize: 16, fontWeight: 600, lineHeight: '20px', color: COLOR.ink}}>{BLOCK_NAME[b.type]}</span>
              <span data-summary style={{flex: 1, minWidth: 0, fontFamily: FONT.body, fontSize: 14, lineHeight: '19px', color: COLOR.ink, overflowWrap: 'anywhere'}}>{empty ? COPY.blocks.emptyNotShown : summary}</span>
              <Icon name={isOpen ? 'chevron-up' : 'chevron-right'} size={18} />
            </button>
            {isOpen && (
              <div style={{display: 'flex', flexDirection: 'column', gap: 12, padding: '0 12px 12px'}}>
                {inline?.(b) && <div data-inline>{inline(b)}</div>}
                {!cover && b.type !== 'newpage' && (
                  <label style={{display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontFamily: FONT.body, fontSize: 15, color: COLOR.ink, cursor: 'pointer'}}>
                    <input type="checkbox" aria-label={COPY.blocks.startsNewPage} checked={!!b.own} style={{width: 24, height: 24, margin: 0, accentColor: COLOR.navy}}
                      onChange={(e) => onChange(blocks.map((x) => (x.id === b.id ? {...x, own: e.currentTarget.checked || undefined} : x)))} />
                    {COPY.blocks.startsNewPage}
                  </label>
                )}
                {!cover && (
                  <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
                    <RButton aria-label={COPY.blocks.moveUp} style={{width: 48, padding: 0}} disabled={!prevShown || prevShown.type === 'cover'}
                      onClick={() => prevShown && onChange(moveTo(blocks, b.id, blocks.indexOf(prevShown)))}><Icon name="up" size={18} /></RButton>
                    <RButton aria-label={COPY.blocks.moveDown} style={{width: 48, padding: 0}} disabled={!nextShown}
                      onClick={() => nextShown && onChange(moveTo(blocks, b.id, blocks.indexOf(nextShown)))}><Icon name="down" size={18} /></RButton>
                    <RButton aria-expanded={wordingShown} onClick={() => setWordingOpen(wordingShown ? null : b.id)}>{wordingShown ? COPY.blocks.closeWording : COPY.blocks.wording}</RButton>
                    <RButton confirm={armed === b.id} onClick={() => {
                      if (armed !== b.id) { armedAt.current = Date.now(); return setArmed(b.id) }
                      if (Date.now() - armedAt.current < DOUBLE_TAP_MS) return
                      setArmed(null)
                      setRow(null)
                      onRemove(b, true) // the second tap is the confirmation
                    }}>{armed === b.id ? COPY.blocks.removeAgain : COPY.blocks.remove}</RButton>
                  </div>
                )}
                {wordingShown && <div data-wording>{body(b)}</div>}
              </div>
            )}
          </div>
        )
      })}
      <button type="button" data-rfocus data-add-toggle aria-expanded={adding} onClick={() => setAdding(!adding)}
        style={{all: 'unset', boxSizing: 'border-box', minHeight: 44, display: 'flex', alignItems: 'center', padding: '0 2px', fontFamily: FONT.head, fontSize: 15, fontWeight: 600, color: COLOR.navy, cursor: 'pointer'}}>
        + {COPY.blocks.add}
      </button>
      {adding && (
        <div data-add-list style={{display: 'flex', flexDirection: 'column', gap: 6}}>
          {ADDABLE.filter((t) => REPEATABLE.includes(t) || !blocks.some((b) => b.type === t && !hidden.has(b.id))).map((t) => (
            <RButton key={t} onClick={() => { setAdding(false); const id = onAdd(t); if (typeof id === 'string') setRow(id) }}>{BLOCK_NAME[t]}</RButton>
          ))}
        </div>
      )}
    </div>
  )
}
