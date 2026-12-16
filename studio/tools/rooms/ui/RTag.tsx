/*
  A status tag. Meaning is carried by form, not hue (navy and ink are close in value):
  needs = solid ink, waiting = 1px ink outline, plain = text only, done = navy with a
  check, alert = solid alert red (overdue, errors).
*/
import type {ReactNode} from 'react'
import {Icon} from './Icon.tsx'
import {COLOR, FONT} from './tokens.ts'

export type TagKind = 'needs' | 'waiting' | 'plain' | 'done' | 'alert'

export function RTag({kind, children}: {kind: TagKind; children: ReactNode}) {
  const look =
    kind === 'needs' ? {background: COLOR.ink, color: COLOR.white, border: '1px solid ' + COLOR.ink}
    : kind === 'waiting' ? {background: COLOR.white, color: COLOR.ink, border: '1px solid ' + COLOR.ink}
    : kind === 'done' ? {background: COLOR.navy, color: COLOR.white, border: '1px solid ' + COLOR.navy}
    : kind === 'alert' ? {background: COLOR.alert, color: COLOR.white, border: '1px solid ' + COLOR.alert}
    : {background: 'transparent', color: COLOR.ink, border: '0'}
  return (
    <span data-rtag={kind} style={{display: 'inline-flex', alignItems: 'center', gap: 6, padding: kind === 'plain' ? 0 : '3px 8px', fontFamily: FONT.head, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', borderRadius: 0, ...look}}>
      {kind === 'done' && <Icon name="check" size={12} />}
      {children}
    </span>
  )
}
