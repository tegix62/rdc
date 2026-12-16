/*
  The Rooms tool's single-line text box: Sanity UI's TextInput on desktop,
  unchanged; a plain browser <input> on a phone. Same reason as
  RoomsTextArea.tsx: with Sanity UI's text fields on the page, iOS Safari
  leaves the top of the editor unpainted. A text area was the first culprit
  found; this is the same kind of field, on the screens that have these.
*/
import {forwardRef} from 'react'
import {TextInput} from '@sanity/ui'
import {useNarrow} from './narrow'

type Props = Omit<React.ComponentPropsWithoutRef<'input'>, 'prefix'> & {
  fontSize?: number
  padding?: number
  prefix?: React.ReactNode
}

export const RoomsTextInput = forwardRef<HTMLInputElement, Props>(function RoomsTextInput({fontSize, padding, prefix, style, ...rest}, ref) {
  const narrow = useNarrow()
  if (!narrow) return <TextInput ref={ref} fontSize={fontSize} padding={padding} prefix={prefix} style={style} {...(rest as any)} />
  const input = (
    <input
      ref={ref}
      {...rest}
      style={{
        display: 'block', flex: 1, minWidth: 0, width: '100%', boxSizing: 'border-box', minHeight: 40, padding: '8px 10px', margin: 0,
        border: '1px solid var(--card-border-color, #c9ccd3)', borderRadius: 0, background: '#fff', color: 'inherit',
        fontFamily: "'Inter Tight', system-ui, -apple-system, 'Segoe UI', sans-serif", fontSize: 16, lineHeight: 1.4,
        WebkitAppearance: 'none', appearance: 'none', ...style,
      }}
    />
  )
  return prefix ? <div style={{display: 'flex', alignItems: 'center'}}>{prefix}{input}</div> : input
})
