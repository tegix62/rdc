/*
  The licensed font files (scripts/fetch-fonts.mjs): kept in Sanity, out of the site's public code, and fetched by the
  preview's build only. A file taken away cannot be brought back, so its bin asks with a second press.
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {IconButton, RButton} from '../button'
import {Icon} from '../icons'
import {say} from '../pages/saving'
import {eatSecondPress} from '../secondPress'
import {INK, LABEL} from '../look'

const KIND = 'site-font'
const FONTS = `*[_type == "sanity.fileAsset" && label == "${KIND}"] | order(originalFilename asc){_id, originalFilename}`
const IS_FONT = /\.(otf|ttf|woff2?)$/i

export function Fonts() {
  const client = useClient({apiVersion: '2024-01-01'})
  const [fonts, setFonts] = useState<{_id: string; originalFilename?: string}[]>([])
  const [ask, setAsk] = useState('') // the one whose bin was pressed once
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const load = useCallback(() => Promise.resolve((client as any).fetch(FONTS)).then((rows: any) => setFonts(rows ?? [])).catch(() => {}), [client])
  useEffect(() => { void load() }, [load])

  const send = async (files: File[]) => {
    const list = files.filter((f) => IS_FONT.test(f.name))
    if (files.length && !list.length) { say('Font files only: .otf, .ttf, .woff or .woff2'); return }
    setBusy(true)
    try {
      for (const f of list) await (client as any).assets.upload('file', f, {filename: f.name, label: KIND})
    } catch { say('The font was not added. Try it again') }
    await load()
    setBusy(false)
  }
  const remove = async (id: string) => {
    if (ask !== id) { setAsk(id); return }
    eatSecondPress()
    setAsk('')
    try { await (client as any).delete(id) } catch { say('The font was not removed. Try it again') }
    await load()
  }
  return (
    <div style={{maxWidth: 560, margin: '0 auto', padding: '0 16px', color: INK}} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!busy) void send([...e.dataTransfer.files]) }}>
      <div style={LABEL}>Fonts</div>
      <div style={{font: '400 14px/20px "Gothic A1", sans-serif', marginTop: 4}}>Used on the preview only</div>
      {fonts.map((f) => (
        <div key={f._id} data-font={f.originalFilename} style={{display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, font: '400 16px/24px "Gothic A1", sans-serif'}}>
          <span style={{flex: 1, minWidth: 0, overflowWrap: 'anywhere'}}>{f.originalFilename ?? f._id}</span>
          {ask === f._id
            ? <RButton confirm data-font-remove onBlur={() => setAsk('')} onClick={() => { void remove(f._id) }}>Remove</RButton>
            : <IconButton icon="remove" label="Remove" onPress={() => { eatSecondPress(); void remove(f._id) }} data-font-remove="" />}
        </div>
      ))}
      <div style={{marginLeft: -10}}>
        <RButton data-font-add aria-label="Add a font" title="Add a font" disabled={busy} busy={busy} style={{width: 44, padding: 0}} onClick={() => file.current?.click()}><Icon name="plus" /></RButton>
      </div>
      <input ref={file} data-font-file type="file" accept=".otf,.ttf,.woff,.woff2" multiple style={{display: 'none'}} onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void send(list) }} />
    </div>
  )
}
