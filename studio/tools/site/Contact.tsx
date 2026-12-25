/*
  Where every Contact button goes (this site's form, or an address elsewhere: `contactUrl`), and the form's words, each
  step as the site draws it, typed where they stand. Emptied, a text is today's again (src/lib/contactCopy.ts).
*/
import {useState} from 'react'
import {FORM_STEPS, FORM_WORDS, type FormWord} from '../../../src/lib/contactCopy'
import {bare} from '../../../src/lib/plain'
import {RButton} from '../button'
import {Field} from '../pages/BlockFace'
import {FormFace} from '../pages/FormFace'
import {LABEL} from '../look'
import {Words} from './Words'
import {SiteDraw} from './SiteDraw'
import {WEB, webAddress} from './Chrome'
import {setField, type Ctl} from './ctl'

const BUTTONS = new Set<FormWord>(['backLabel', 'nextLabel', 'submitLabel'])

export function Contact({ctl}: {ctl: Ctl}) {
  const url: string = ctl.s.contactUrl ?? ''
  const [asked, setAsked] = useState(false) // "Another address" chosen, nothing typed yet
  const other = !!url || asked
  const word = (field: FormWord) => (
    <Words label={field} value={ctl.f[field]} fallback={FORM_WORDS[field]} shown={BUTTONS.has(field) ? bare(ctl.f[field]?.trim() || FORM_WORDS[field]) : undefined}
      onSave={(v) => setField(ctl, 'f', field, v === FORM_WORDS[field] ? '' : v)} style={{display: 'inline' /* a required mark stays beside its words */}} />
  )
  return (
    <>
      <div style={{maxWidth: 560, margin: '0 auto', padding: '0 16px'}}>
        <div style={LABEL}>Contact goes to</div>
        <div style={{display: 'flex', flexWrap: 'wrap', marginLeft: -12}}>
          <RButton data-contact="form" aria-pressed={!other} onClick={() => { setAsked(false); setField(ctl, 's', 'contactUrl', '') }}>This site&rsquo;s form</RButton>
          <RButton data-contact="other" aria-pressed={other} onClick={() => setAsked(true)}>Another address</RButton>
        </div>
        {other && <div style={{marginTop: 8}}><Field name="link" say="Address" value={url} focus={asked && !url} problem={(v) => (v.trim() && !webAddress(v) ? WEB : null)} onFocus={() => {}} onDone={(v) => { if (!v.trim()) setField(ctl, 's', 'contactUrl', ''); else if (webAddress(v)) setField(ctl, 's', 'contactUrl', webAddress(v)!) }} /></div>}
      </div>
      <SiteDraw data-section="form" style={{maxWidth: 560, margin: '24px auto 0', padding: '0 16px'}}>
        {FORM_STEPS.map((_, i) => <div key={i} data-step={i} style={{marginTop: i ? 16 : 0}}><FormFace part={i} word={word} /></div>)}
      </SiteDraw>
    </>
  )
}
