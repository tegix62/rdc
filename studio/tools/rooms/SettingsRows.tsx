/*
  Rows of settings, ONE open at a time, gray until opened: Manage's panel on a computer and Room settings on a phone.
*/
import type {ReactNode} from 'react'
import {Icon} from '../icons'
import {COLOR, FONT} from '../look'

export function SettingsRows<K extends string>({rows, open, onOpen}: {rows: [K, string, () => ReactNode][]; open: K | null; onOpen: (k: K | null) => void}) {
  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 6}}>
      {rows.map(([k, name, body]) => {
        const on = open === k
        return (
          <div key={k} style={{background: on ? COLOR.white : COLOR.gray, border: `1px solid ${on ? COLOR.ink : COLOR.gray}`}}>
            <button type="button" data-rfocus data-settings-row={k} aria-expanded={on} onClick={() => onOpen(on ? null : k)}
              style={{all: 'unset', boxSizing: 'border-box', width: '100%', minHeight: 56, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer'}}>
              <span style={{flex: 1, fontFamily: FONT.head, fontSize: 17, fontWeight: 600, color: COLOR.ink}}>{name}</span>
              <Icon name={on ? 'chevron-up' : 'chevron-right'} size={18} />
            </button>
            {on && <div data-settings-open={k} style={{padding: '0 12px 12px'}}>{body()}</div>}
          </div>
        )
      })}
    </div>
  )
}
