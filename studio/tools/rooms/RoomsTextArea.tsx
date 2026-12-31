/*
  The Rooms tool's many-line text box: the same square box as Page settings (../look.ts FIELD), grown to its rows. A
  plain browser <textarea> on every screen: iOS Safari left the whole top of the update editor unpainted whenever a
  Sanity UI TextArea was on the page (found by hiding pieces of the page one at a time, 2026-12-16).
*/
import {FIELD} from '../look'

export function RoomsTextArea({rows = 3, style, ...rest}: React.ComponentPropsWithoutRef<'textarea'>) {
  return <textarea rows={rows} {...rest} style={{...FIELD, height: 'auto', margin: 0, padding: '8px 10px', lineHeight: '22px', resize: 'vertical', WebkitAppearance: 'none', appearance: 'none', ...style}} />
}
