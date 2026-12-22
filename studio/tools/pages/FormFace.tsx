/*
  PAGES: a picture of the contact form's first step, filling its box, with the form's own default words. Tops and
  heights are the site's (src/components/ContactForm.astro); what is typed there is not, and there is nothing to set.
*/
import type {CSSProperties} from 'react'

const NAVY = '#002885'
const NAVY_DARK = '#001c5e'
const INK = '#1a1a1a'
const RULE = '#e5e5e5'
const HEAD = '"Inter Tight Variable", "Inter Tight", sans-serif'
const LABELS = ['Full name *', 'Email address *', 'Company / organisation']

export function FormFace() {
  const line: CSSProperties = {font: `700 16px/24px ${HEAD}`, color: NAVY, whiteSpace: 'nowrap', overflow: 'hidden'}
  return (
    <div data-form-face style={{width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#fff', overflow: 'hidden', font: '400 16px/24px "Gothic A1", sans-serif', color: INK}}>
      <div style={{flex: '1 1 0', minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative', margin: '12px 0 32px', border: `1px solid ${RULE}`, padding: '26px 13px 0'}}>
        <span style={{...line, position: 'absolute', left: 13, top: -13, padding: '0 2px', background: '#fff'}}>Welcome!</span>
        <span>This form is designed to help understand your business, and its compatibility for logo and brand design. Let’s get started.</span>
        {LABELS.map((l) => (
          <div key={l} style={{flex: '0 0 auto', marginTop: 24}}>
            <div style={line}>{l}</div>
            <div data-form-box style={{height: 46, marginTop: 8, boxSizing: 'border-box', border: `1px solid ${INK}`}} />
          </div>
        ))}
      </div>
      <span data-form-next style={{flex: '0 0 auto', alignSelf: 'flex-end', boxSizing: 'border-box', height: 44, padding: '10px 24px 7px', background: NAVY, color: '#fff', borderBottom: `5px solid ${NAVY_DARK}`, font: `700 16px/22px ${HEAD}`}}>Next</span>
    </div>
  )
}
