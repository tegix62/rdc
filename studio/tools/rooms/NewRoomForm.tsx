/*
  New room or deck, as quick as New page: the name, what kind it starts as, Create. A deck needs only its name. The address comes from the name (press
  it to change it; it cannot be changed later). Everything else has its home in the room: people and their contract link
  under Manage, People; the scope under Manage, Room settings; their link from Copy link.
  Plain elements; every word from ui/copy.ts.
*/
import {useEffect, useState} from 'react'
import {COPY} from './ui/copy'
import {RButton} from '../button'
import {COLOR, FONT, LABEL} from '../look'

type Api = <T = any>(path: string, init?: RequestInit & {json?: unknown}) => Promise<T>
const N = COPY.newRoom
const KIT_ORDER = ['Pitch', 'Weekly', 'Brand identity']
/** How often a room made from this kit expects an update (days); kits not listed have no schedule. */
const KIT_CADENCE: Record<string, number> = {Weekly: 7}
// an address starts and ends with a letter or digit (the server refuses a leading or trailing hyphen)
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '')

export function NewRoomForm({api, onCreated, onFail, deck: startDeck = false}: {/** opened from the plus by Decks */ deck?: boolean; api: Api; onCreated: (id: number) => void; onFail: (e: unknown) => void}) {
  const [company, setCompany] = useState('')
  const [slug, setSlug] = useState('')
  const [touched, setTouched] = useState(false)
  const [editing, setEditing] = useState(false) // the address is open to change
  const [kits, setKits] = useState<string[]>(['Brand identity'])
  const [kit, setKit] = useState('Brand identity')
  const [busy, setBusy] = useState(false)
  const [deck, setDeck] = useState(startDeck)
  const [taken, setTaken] = useState(false)
  useEffect(() => {
    api<{name: string}[]>('/templates').then((t) => {
      const names = t.map((x) => x.name)
      setKits([...KIT_ORDER.filter((k) => names.includes(k)), ...names.filter((n) => !KIT_ORDER.includes(n))])
    }).catch(onFail)
  }, [api, onFail])
  const s = touched ? slug : slugify(company)
  const ok = !!company.trim() && (deck || s.length >= 2)
  // a name no address can be made from needs one typed
  const showAddress = !deck && (editing || taken || (!!company.trim() && !touched && s.length < 2))

  const make = async () => {
    if (!ok || busy) return
    setTaken(false)
    setBusy(true)
    let made: {id: number}
    try {
      made = await api<{id: number}>('/rooms', {method: 'POST', json: deck ? {company: company.trim(), deck: true} : {company: company.trim(), slug: s, templateName: kit}})
    } catch (e) {
      setBusy(false)
      if (/UNIQUE|slug/i.test(e instanceof Error ? e.message : String(e))) setTaken(true)
      else onFail(e)
      return
    }
    // the room exists from here: open it whatever else fails, rather than leave the form to make a second one
    if (!deck && KIT_CADENCE[kit]) { try { await api(`/rooms/${made.id}`, {method: 'PATCH', json: {cadence_days: KIT_CADENCE[kit]}}) } catch { /* set it later in Room settings */ } }
    onCreated(made.id)
  }

  const hint = {fontFamily: FONT.body, fontSize: 14, color: COLOR.ink, margin: 0} as const
  const input = {boxSizing: 'border-box', width: '100%', minHeight: 44, padding: '8px 10px', border: '1px solid ' + COLOR.ink, borderRadius: 0, background: COLOR.white, color: COLOR.ink, fontFamily: FONT.body, fontSize: 16} as const
  return (
    <form data-new-room onSubmit={(e) => { e.preventDefault(); void make() }} style={{padding: 16, background: COLOR.white, display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 520, color: COLOR.ink}}>
      <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
        <label style={{display: 'flex', flexDirection: 'column', gap: 4}}>
          <span style={LABEL}>{deck ? N.deckName : N.company}</span>
          <input aria-label={deck ? N.deckName : N.company} autoFocus value={company} autoCapitalize="off" autoCorrect="off" onChange={(e) => setCompany(e.currentTarget.value)} style={input} />
        </label>
        {/* its line is there before it has words, so nothing under it moves while the name is typed */}
        {!deck && !showAddress && <button type="button" data-rfocus data-room-slug aria-label={N.address} onClick={() => setEditing(true)} style={{...hint, visibility: s ? 'visible' : 'hidden', alignSelf: 'flex-start', minHeight: 44, padding: 0, border: 0, background: 'none', textDecoration: 'underline', cursor: 'pointer', textAlign: 'left', overflowWrap: 'anywhere'}}>rumeaudesign.co/for/{s}</button>}
      </div>
      {showAddress && (
        <label style={{display: 'flex', flexDirection: 'column', gap: 4}}>
          <span style={LABEL}>{N.address}</span>
          <input aria-label={N.address} value={s} autoCapitalize="off" autoCorrect="off" onChange={(e) => { setTouched(true); setEditing(true); setSlug(slugify(e.currentTarget.value)) }} style={input} />
          <span style={hint}>/for/{s}</span>
        </label>
      )}
      {taken && <p data-new-room-error role="alert" style={{...hint, color: COLOR.alert, fontWeight: 600}}>{N.taken}</p>}
      <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
        <span style={LABEL}>{N.kind}</span>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          {kits.map((k, i) => (
            <RButton key={k} edge={i === 0} data-kit aria-pressed={!deck && k === kit} onClick={() => { setKit(k); setDeck(false) }} style={{minHeight: 44}}>{k}</RButton>
          ))}
          <RButton data-kit aria-pressed={deck} onClick={() => setDeck(true)} style={{minHeight: 44}}>{N.deck}</RButton>
        </div>
        <p data-kit-note style={hint}>{deck ? N.deckNote : N.kitNotes[kit] ?? N.kitOther}</p>
      </div>
      <RButton edge type="submit" variant="primary" disabled={!ok || busy} busy={busy} style={{minHeight: 48, alignSelf: 'flex-start'}}>{busy ? (deck ? N.makingDeck : N.making) : deck ? N.createDeck : N.create}</RButton>
    </form>
  )
}
