/*
  THE CONTACT FORM, DRAWN: the site's own markup and styles (src/components/ContactForm.astro), with nothing to press or
  type in. One drawing for Pages and the Site tab, so they cannot disagree.
  Pages (no `word`): the first step and its button, filling the piece's box, with the words saved in the contactForm
  document. Site: one part of FORM_STEPS at a time (`part`), each word drawn by `word`, which may let it be typed.
*/
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import type {ReactNode} from 'react'
import {useClient} from 'sanity'
import {formWords, type FormWord} from '../../../src/lib/contactCopy'
import {bare} from '../../../src/lib/plain'
import {SiteDraw} from '../site/SiteDraw'

type Words = (field: FormWord) => ReactNode

const Box = ({area, children}: {area?: boolean; children?: ReactNode}) => <div data-form-box data-area={area || undefined}>{children}</div>
const Star = () => <span className="contact-form__required"> *</span>
function Labelled({label, help, required, area, placeholder}: {label: ReactNode; help?: ReactNode; required?: boolean; area?: boolean; placeholder?: ReactNode}) {
  return (
    <div className="contact-form__field">
      <span>{label}{required && <Star />}{help && <small>{help}</small>}</span>
      <Box area={area}>{placeholder}</Box>
    </div>
  )
}
function Step({heading, required, children}: {heading: ReactNode; required?: boolean; children?: ReactNode}) {
  return (
    <fieldset className="contact-form__step">
      <legend className="contact-form__step-heading">{heading}{required && <Star />}</legend>
      {children}
    </fieldset>
  )
}

/* FORM_STEPS, in order: five steps, the buttons, the thank-you */
const PARTS: ((w: Words) => ReactNode)[] = [
  (w) => (
    <Step heading={w('step1Heading')}>
      <div className="contact-form__step-copy">{w('step1Copy')}</div>
      <Labelled label={w('nameLabel')} required />
      <Labelled label={w('emailLabel')} required />
      <Labelled label={w('companyLabel')} />
    </Step>
  ),
  (w) => (
    <Step heading={w('step2Heading')}>
      <Labelled label={w('businessLabel')} help={w('businessHelp')} required area placeholder={w('businessPlaceholder')} />
      <Labelled label={w('goalsLabel')} help={w('goalsHelp')} required area placeholder={w('goalsPlaceholder')} />
    </Step>
  ),
  (w) => (
    <Step heading={w('step3Heading')} required>
      <div className="contact-form__scale">{Array.from({length: 11}, (_, n) => <div key={n} className="contact-form__scale-option"><span>{n}</span></div>)}</div>
    </Step>
  ),
  (w) => (
    <Step heading={w('step4Heading')}>
      <Labelled label={w('timeframeLabel')} help={w('timeframeHelp')} required />
      <div className="contact-form__field">
        <span>{w('budgetLabel')}<Star /><small>{w('budgetHelp')}</small></span>
        <div className="budget-slider">
          <div className="budget-slider__handles">
            <div className="budget-slider__track"><div className="budget-slider__range" style={{left: 0, width: '33.3%'}} /></div>
            <i data-form-thumb style={{left: 0}} /><i data-form-thumb style={{left: 'calc(33.3% - 7px)'}} />
          </div>
          <div className="budget-slider__labels"><span className="budget-slider__value">$1,500</span><span className="budget-slider__value">$3,000</span></div>
        </div>
        <div className="contact-form__checkbox"><i data-form-tick /><span>{w('budgetNotSureLabel')}</span></div>
      </div>
      <Labelled label={w('foundViaLabel')} required placeholder={w('foundViaPlaceholder')} />
    </Step>
  ),
  (w) => (
    <Step heading={w('step5Heading')}>
      <div className="contact-form__step-copy">{w('step5Copy')}</div>
      <div className="contact-form__field"><Box /></div>
    </Step>
  ),
  (w) => (
    <div className="contact-form__nav">
      <div className="button button--outline">{w('backLabel')}</div>
      <div className="button contact-form__next">{w('nextLabel')}</div>
      <div className="button contact-form__submit">{w('submitLabel')}</div>
    </div>
  ),
  (w) => (
    <div className="contact-form__done">
      <h2>{w('doneHeading')}</h2>
      <div style={{margin: '1em 0'}}><a style={{textDecoration: 'underline'}}>{w('doneBody')}</a></div>
      <div className="contact-form__signature">{w('doneSignature')}</div>
    </div>
  ),
]

export function FormFace({word, part = 0, onTall}: {word?: Words; part?: number; /** how tall it is drawn: its box on a page is at least that */ onTall?: (h: number) => void}) {
  if (word) return <>{PARTS[part](word)}</>
  return <Saved onTall={onTall} />
}

/* in a piece's box on a page: the draft's words, else the published ones */
function Saved({onTall}: {onTall?: (h: number) => void}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [form, setForm] = useState<any>(null)
  useEffect(() => {
    let live = true
    Promise.resolve(client.fetch(`*[_id in [$d, $p]]`, {d: 'drafts.contactForm', p: 'contactForm'}))
      .then((rows: any) => { if (live) setForm(rows?.find((r: any) => r._id.startsWith('drafts.')) ?? rows?.[0] ?? null) })
      .catch(() => { /* today's words */ })
    return () => { live = false }
  }, [client])
  const words = formWords(form)
  const box = useRef<HTMLDivElement>(null)
  const tall = useRef(onTall)
  tall.current = onTall
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => tall.current?.(el.offsetHeight)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <SiteDraw data-form-face="" className="work-section--contact" style={{width: '100%', height: '100%', overflow: 'hidden'}}>
      <div ref={box} style={{display: 'flow-root'}}>
        {PARTS[0](words)}
        <div className="contact-form__nav"><div data-form-next className="button contact-form__next">{bare(words('nextLabel'))}</div></div>
      </div>
    </SiteDraw>
  )
}
