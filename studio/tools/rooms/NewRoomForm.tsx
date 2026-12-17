/*
  New room, one screen on phone and desktop (board 2): company, their email, a Kind that sets the starting blocks and
  stages (a kit is a template), an optional contract link, Create room or Create and copy link. Plain elements; every
  word from ui/copy.ts. The room, the first person and their contract link are made with the existing calls.
*/
import {useEffect, useState} from 'react'
import {COPY} from './ui/copy'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'

type Api = <T = any>(path: string, init?: RequestInit & {json?: unknown}) => Promise<T>
const N = COPY.newRoom
const KIT_ORDER = ['Pitch', 'Weekly', 'Brand identity']
/** How often a room made from this kit expects an update (days); kits not listed have no schedule. */
const KIT_CADENCE: Record<string, number> = {Weekly: 7}
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}
// an address starts and ends with a letter or digit (the server refuses a leading or trailing hyphen)
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '')

export function NewRoomForm({api, onCreated, onFail, onCancel}: {api: Api; onCreated: (id: number, notice?: string, scope?: string) => void; onFail: (e: unknown) => void; onCancel: () => void}) {
  const [company, setCompany] = useState('')
  const [slug, setSlug] = useState('')
  const [touched, setTouched] = useState(false)
  const [personName, setPersonName] = useState('')
  const [scope, setScope] = useState('')
  const [email, setEmail] = useState('')
  const [contract, setContract] = useState('')
  const [kits, setKits] = useState<string[]>(['Brand identity'])
  const [kit, setKit] = useState('Brand identity')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<{where: 'address' | 'contract'; text: string} | null>(null)
  useEffect(() => {
    api<{name: string}[]>('/templates').then((t) => {
      const names = t.map((x) => x.name)
      setKits([...KIT_ORDER.filter((k) => names.includes(k)), ...names.filter((n) => !KIT_ORDER.includes(n))])
    }).catch(onFail)
  }, [api, onFail])
  const s = touched ? slug : slugify(company)
  const ok = !!company.trim() && s.length >= 2

  const make = async (copy: boolean) => {
    if (!ok || busy) return
    setProblem(null)
    // a contract link is checked before anything is made, so a typo cannot leave a half-made room
    if (contract.trim() && !/^https?:\/\/\S+$/i.test(contract.trim())) { setProblem({where: 'contract', text: N.contractBad}); return }
    setBusy(true)
    let made: {id: number} | null = null
    let notice: string | undefined
    // the copy has to start inside the tap: Safari on iPhone refuses a clipboard write that comes after the room calls, unless it is handed a promise
    let copied: Promise<void> | null = null
    let linkOut: (l: string) => void = () => {}
    let linkFail: (e: unknown) => void = () => {}
    if (copy) {
      const linkText = new Promise<string>((res, rej) => { linkOut = res; linkFail = rej })
      const CI = (window as unknown as {ClipboardItem?: new (d: Record<string, Promise<Blob>>) => unknown}).ClipboardItem
      copied = CI && navigator.clipboard?.write
        ? navigator.clipboard.write([new CI({'text/plain': linkText.then((t) => new Blob([t], {type: 'text/plain'}))}) as ClipboardItem])
        : linkText.then((t) => navigator.clipboard.writeText(t))
      copied.catch(() => {})
    }
    try {
      made = await api<{id: number}>('/rooms', {method: 'POST', json: {company: company.trim(), slug: s, templateName: kit}})
      if (KIT_CADENCE[kit]) { try { await api(`/rooms/${made.id}`, {method: 'PATCH', json: {cadence_days: KIT_CADENCE[kit]}}) } catch { /* set it later in Room settings */ } }
      // a person is made when there is an email, a contract link or a link to copy; named after the company
      if (email.trim() || contract.trim() || copy) {
        const who = await api<{person: {id: number}; link: string}>(`/rooms/${made.id}/people`, {method: 'POST', json: {name: personName.trim() || company.trim(), email: email.trim() || undefined}})
        if (contract.trim()) await api(`/people/${who.person.id}`, {method: 'PATCH', json: {contractUrl: contract.trim()}})
        if (copy) {
          linkOut(who.link)
          try { await copied; notice = N.copied.replace('{name}', personName.trim() || company.trim()) } catch { notice = N.copyFailed }
        }
      }
    } catch (e) {
      linkFail(e)
      const msg = e instanceof Error ? e.message : String(e)
      // the room itself exists once the first call went through: open it rather than leave the form to make a second one
      if (!made) {
        setBusy(false)
        if (/UNIQUE|slug/i.test(msg)) setProblem({where: 'address', text: N.taken})
        else onFail(e)
        return
      }
      onFail(e)
    }
    setBusy(false)
    onCreated(made!.id, notice, scope.trim() || undefined)
  }

  const label = {fontFamily: FONT.head, fontSize: 15, fontWeight: 600, color: COLOR.ink} as const
  const hint = {fontFamily: FONT.body, fontSize: 14, color: COLOR.ink, margin: 0} as const
  const input = {boxSizing: 'border-box', width: '100%', minHeight: 44, padding: '8px 10px', border: '1px solid ' + COLOR.ink, borderRadius: 0, background: COLOR.white, color: COLOR.ink, fontFamily: FONT.body, fontSize: 16} as const
  const field = (name: string, value: string, set: (v: string) => void, extra: {placeholder?: string; hint?: string; type?: string; onChange?: (v: string) => void} = {}) => (
    <label style={{display: 'flex', flexDirection: 'column', gap: 4}}>
      <span style={label}>{name}</span>
      <input aria-label={name} value={value} placeholder={extra.placeholder} type={extra.type ?? 'text'} autoCapitalize="off" autoCorrect="off" onChange={(e) => (extra.onChange ?? set)(e.currentTarget.value)} style={input} />
      {extra.hint && <span style={hint}>{extra.hint}</span>}
    </label>
  )
  return (
    <div data-new-room style={{padding: 16, background: COLOR.white, display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 520, color: COLOR.ink}}>
      <style>{R_CSS}</style>
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
        <h2 style={{margin: 0, fontFamily: FONT.head, fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em'}}>{N.title}</h2>
        <RButton onClick={onCancel} style={{minHeight: 44}}>{N.cancel}</RButton>
      </div>
      {field(N.company, company, setCompany, {placeholder: 'Halfmoon Coffee'})}
      {field(N.address, s, setSlug, {onChange: (v) => { setTouched(true); setSlug(slugify(v)) }, hint: `/for/${s}`})}
      {problem?.where === 'address' && <p data-new-room-error style={{...hint, color: COLOR.alert, fontWeight: 600}}>{problem.text}</p>}
      {field(N.name, personName, setPersonName, {hint: N.nameHint})}
      {field(N.email, email, setEmail, {type: 'email', hint: N.emailHint})}
      <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
        <span style={label}>{N.kind}</span>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          {kits.map((k) => (
            <RButton key={k} data-kit aria-pressed={k === kit} onClick={() => setKit(k)} style={{minHeight: 44, ...(k === kit ? SELECTED : {})}}>{k}</RButton>
          ))}
        </div>
        <p data-kit-note style={hint}>{N.kitNotes[kit] ?? N.kitOther}</p>
      </div>
      {field(N.contract, contract, setContract, {placeholder: 'https://', hint: N.contractHint})}
      {problem?.where === 'contract' && <p data-new-room-error style={{...hint, color: COLOR.alert, fontWeight: 600}}>{problem.text}</p>}
      <label style={{display: 'flex', flexDirection: 'column', gap: 4}}>
        <span style={label}>{N.scope}</span>
        <textarea aria-label={N.scope} rows={4} value={scope} onChange={(e) => setScope(e.currentTarget.value)} style={{...input, minHeight: 96, resize: 'vertical'}} />
        <span style={hint}>{N.scopeHint}</span>
      </label>
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
        <RButton variant="primary" disabled={!ok || busy} busy={busy} onClick={() => make(false)} style={{minHeight: 48}}>{busy ? N.making : N.create}</RButton>
        <RButton disabled={!ok || busy} onClick={() => make(true)} style={{minHeight: 48}}>{N.createCopy}</RButton>
      </div>
    </div>
  )
}
