/*
  New room, as quick as New page: the name, what kind it starts as, Create room. The address comes from the name (press
  it to change it; it cannot be changed later). Everything else has its home in the room: people and their contract link
  under Manage, People; the scope under Manage, Room settings; their link from Copy link.
  Plain elements; every word from ui/copy.ts.
*/
import {useEffect, useState} from 'react'
import {COPY} from './ui/copy'
import {RButton} from './ui/RButton'
import {SELECTED} from './ui/states'
import {COLOR, FONT} from '../look'

type Api = <T = any>(path: string, init?: RequestInit & {json?: unknown}) => Promise<T>
const N = COPY.newRoom
const KIT_ORDER = ['Pitch', 'Weekly', 'Brand identity']
/** How often a room made from this kit expects an update (days); kits not listed have no schedule. */
const KIT_CADENCE: Record<string, number> = {Weekly: 7}
// an address starts and ends with a letter or digit (the server refuses a leading or trailing hyphen)
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '')

export function NewRoomForm({api, onCreated, onFail}: {api: Api; onCreated: (id: number) => void; onFail: (e: unknown) => void}) {
  const [company, setCompany] = useState('')
  const [slug, setSlug] = useState('')
  const [touched, setTouched] = useState(false)
  const [editing, setEditing] = useState(false) // the address is open to change
  const [kits, setKits] = useState<string[]>(['Brand identity'])
  const [kit, setKit] = useState('Brand identity')
  const [busy, setBusy] = useState(false)
  const [taken, setTaken] = useState(false)
  useEffect(() => {
    api<{name: string}[]>('/templates').then((t) => {
      const names = t.map((x) => x.name)
      setKits([...KIT_ORDER.filter((k) => names.includes(k)), ...names.filter((n) => !KIT_ORDER.includes(n))])
    }).catch(onFail)
  }, [api, onFail])
  const s = touched ? slug : slugify(company)
  const ok = !!company.trim() && s.length >= 2
  // a name no address can be made from needs one typed
  const showAddress = editing || taken || (!!company.trim() && !touched && s.length < 2)

  const make = async () => {
    if (!ok || busy) return
    setTaken(false)
    setBusy(true)
    let made: {id: number}
    try {
      made = await api<{id: number}>('/rooms', {method: 'POST', json: {company: company.trim(), slug: s, templateName: kit}})
    } catch (e) {
      setBusy(false)
      if (/UNIQUE|slug/i.test(e instanceof Error ? e.message : String(e))) setTaken(true)
      else onFail(e)
      return
    }
    // the room exists from here: open it whatever else fails, rather than leave the form to make a second one
    if (KIT_CADENCE[kit]) { try { await api(`/rooms/${made.id}`, {method: 'PATCH', json: {cadence_days: KIT_CADENCE[kit]}}) } catch { /* set it later in Room settings */ } }
    onCreated(made.id)
  }

  const label = {fontFamily: FONT.head, fontSize: 15, fontWeight: 600, color: COLOR.ink} as const
  const hint = {fontFamily: FONT.body, fontSize: 14, color: COLOR.ink, margin: 0} as const
  const input = {boxSizing: 'border-box', width: '100%', minHeight: 44, padding: '8px 10px', border: '1px solid ' + COLOR.ink, borderRadius: 0, background: COLOR.white, color: COLOR.ink, fontFamily: FONT.body, fontSize: 16} as const
  return (
    <form data-new-room onSubmit={(e) => { e.preventDefault(); void make() }} style={{padding: 16, background: COLOR.white, display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 520, color: COLOR.ink}}>
      <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
        <label style={{display: 'flex', flexDirection: 'column', gap: 4}}>
          <span style={label}>{N.company}</span>
          <input aria-label={N.company} autoFocus value={company} placeholder="Halfmoon Coffee" autoCapitalize="off" autoCorrect="off" onChange={(e) => setCompany(e.currentTarget.value)} style={input} />
        </label>
        {!showAddress && !!s && <button type="button" data-rfocus data-room-slug aria-label={N.address} onClick={() => setEditing(true)} style={{...hint, alignSelf: 'flex-start', minHeight: 44, padding: 0, border: 0, background: 'none', textDecoration: 'underline', cursor: 'pointer', textAlign: 'left', overflowWrap: 'anywhere'}}>rumeaudesign.co/for/{s}</button>}
      </div>
      {showAddress && (
        <label style={{display: 'flex', flexDirection: 'column', gap: 4}}>
          <span style={label}>{N.address}</span>
          <input aria-label={N.address} value={s} autoCapitalize="off" autoCorrect="off" onChange={(e) => { setTouched(true); setEditing(true); setSlug(slugify(e.currentTarget.value)) }} style={input} />
          <span style={hint}>/for/{s}</span>
        </label>
      )}
      {taken && <p data-new-room-error role="alert" style={{...hint, color: COLOR.alert, fontWeight: 600}}>{N.taken}</p>}
      <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
        <span style={label}>{N.kind}</span>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          {kits.map((k) => (
            <RButton key={k} data-kit aria-pressed={k === kit} onClick={() => setKit(k)} style={{minHeight: 44, ...(k === kit ? SELECTED : {})}}>{k}</RButton>
          ))}
        </div>
        <p data-kit-note style={hint}>{N.kitNotes[kit] ?? N.kitOther}</p>
      </div>
      <RButton type="submit" variant="primary" disabled={!ok || busy} busy={busy} style={{minHeight: 48, alignSelf: 'flex-start'}}>{busy ? N.making : N.create}</RButton>
    </form>
  )
}
