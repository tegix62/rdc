/*
  A question or a small form over the page, drawn at the top of the page: inside a sticky column it would sit under the preview.
  A click beside it or Escape closes it. data-rooms-root gives it the tool's own fonts and finger sizes.
*/
import {useEffect, type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {Card} from '@sanity/ui'

export function Dialog({label, width, onClose, children}: {label: string; width: number; /** nothing while it is busy */ onClose?: () => void; children: ReactNode}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return createPortal(
    <div data-rooms-root role="dialog" aria-label={label} onClick={(e) => e.target === e.currentTarget && onClose?.()}
      style={{position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.35)', display: 'grid', placeItems: 'center', padding: 16}}>
      <Card padding={3} border style={{width: `min(${width}px, 100%)`, maxHeight: '90vh', overflow: 'auto', borderRadius: 0}}>{children}</Card>
    </div>,
    document.body,
  )
}
