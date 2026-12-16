/*
  The Rooms tool's multi-line text box.

  On desktop it is Sanity UI's TextArea, unchanged. On a phone it is a plain
  browser <textarea>: iOS Safari left the whole top of the update editor
  unpainted whenever a Sanity UI TextArea was on the page (found by hiding
  pieces of the page one at a time, 2026-12-16: hiding the editors inside the
  block cards cured it). Same props, same look as near as a plain box gets.
*/
import {TextArea} from '@sanity/ui'
import {useNarrow} from './narrow'

type Props = {
  rows?: number
  fontSize?: number
  value?: string
  placeholder?: string
  autoFocus?: boolean
  'aria-label'?: string
  onChange?: (e: any) => void
  onBlur?: (e: any) => void
  [key: string]: any
}

export function RoomsTextArea({rows = 3, fontSize, ...rest}: Props) {
  const narrow = useNarrow()
  if (!narrow) return <TextArea rows={rows} fontSize={fontSize} {...rest} />
  return (
    <textarea
      rows={rows}
      {...rest}
      style={{
        display: 'block', width: '100%', boxSizing: 'border-box', padding: '8px 10px', margin: 0,
        border: '1px solid var(--card-border-color, #c9ccd3)', borderRadius: 0, background: '#fff', color: 'inherit',
        fontFamily: "'Inter Tight', system-ui, -apple-system, 'Segoe UI', sans-serif", fontSize: 16, lineHeight: 1.4, resize: 'vertical', WebkitAppearance: 'none', appearance: 'none',
      }}
    />
  )
}
