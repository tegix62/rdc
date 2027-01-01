/*
  PAGES: what a page and a blog post are both edited in. Each editor draws its own pieces where its own site code puts
  them (PageCanvas: rows; PostCanvas: boxes); what is round them is here, once: what is being typed and asked for, the
  area that scrolls and stays clear of the keyboard, and a phone's picked buttons going into its bottom bar.
*/
import {useEffect, useRef, useState} from 'react'
import type {ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {COLOR} from '../look'
import {useArea} from './feel'
import {useHold} from './hold'
import {useKeepTyping} from './useKeepTyping'
import {caretLine} from './TypeWords'
import type {RowTyping} from './RowWords'
import type {LastTap} from './taps'

/** `doc`: a drag still in the hand is given up when it changes. */
export function useCanvas<Asked, Typing extends RowTyping = RowTyping>(doc = '') {
  const {scroller, area} = useArea()
  const [asked, setAsked] = useState<Asked | null>(null) // the box the pictures are shown for
  const [fresh, setFresh] = useState<string | null>(null) // the Button, Embed or video just placed: its first field takes the cursor
  const [typingField, setTypingField] = useState(false)
  const [rowTyping, setRowTyping] = useState<Typing | null>(null) // a row's heading or a picture's caption being typed
  const lastTap = useRef<LastTap>(null)
  const hold = useHold()
  /* stops following the hand (carry.ts) */
  const carried = useRef<(() => void) | null>(null)
  useEffect(() => () => carried.current?.(), [doc])
  return {scroller, area, asked, setAsked, fresh, setFresh, typingField, setTypingField, rowTyping, setRowTyping, lastTap, hold, carried}
}

/**
 * `typing`: words or a field are being typed in (`typingAt` changes when they are others). `choosing`: the add menu is
 * open, and a phone makes room under the page for it. `above`: what stands over the page (a case study's top). `wrap`:
 * the page's drawn size. `actions`: a picked piece's buttons, which a phone shows in `slot`. `under`: below the area that
 * scrolls. `onEmpty`: a press beside the page.
 */
export function CanvasFrame({scroller, phone, zoomedIn, beside, typing, typingAt, choosing, above, wrap, actions, slot, under, post, onPointerDownCapture, onEmpty, children}: {
  scroller: React.RefObject<HTMLDivElement | null>; phone?: 'phone' | 'wide'; zoomedIn?: boolean; beside?: unknown; typing: boolean; typingAt: unknown[]; choosing: boolean
  above?: ReactNode; wrap: {width: number; height?: number}; actions: ReactNode; slot?: HTMLElement | null; under?: ReactNode; post?: boolean
  onPointerDownCapture: () => void; onEmpty: () => void; children: ReactNode
}) {
  /* the keyboard must not cover the line being typed: scroll it into the part of the screen the keyboard leaves */
  const kbPad = useKeepTyping(!!phone && !beside && typing, scroller, () => caretLine() ?? scroller.current?.querySelector<HTMLElement>('[data-typing], [data-page] [contenteditable], [data-block-fields] :focus') ?? null, typingAt)
  return (
    <div style={{position: 'absolute', inset: 0, ...(phone && {display: 'flex', flexDirection: 'column'})}}>
      <div ref={scroller} data-canvas data-post={post ? '' : undefined} data-phone={phone} onPointerDownCapture={onPointerDownCapture} onPointerDown={(e) => { if (e.target === e.currentTarget) onEmpty() }}
        style={{...(phone ? {position: 'relative', flex: '1 1 0', minHeight: 0} : {position: 'absolute', inset: 0}), overflowX: phone === 'wide' && zoomedIn ? 'auto' : 'hidden', overflowY: 'auto', background: COLOR.white, paddingBottom: kbPad || (phone && choosing ? 320 : undefined), boxSizing: 'border-box', overscrollBehavior: phone ? 'contain' : undefined}}>
        {above}
        <div data-page-wrap style={{position: 'relative', ...wrap, margin: phone ? '0 auto 140px' : above ? '0 auto 96px' : '24px auto 96px', background: COLOR.white, outline: 'none'}}>{children}</div>
      </div>
      {phone && actions && slot && createPortal(actions, slot)}
      {under}
    </div>
  )
}
