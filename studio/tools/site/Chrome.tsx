/*
  The header and the footer, drawn by the site's own styles (src/layouts/Layout.astro, src/components/SiteFooter.astro)
  and changed where they stand: the logo, each link's words and where it goes, the buttons' words, the social links, the
  line, the name on the copyright line. The footer's columns of case studies come from Pages and are only shown.
*/
import {useState} from 'react'
import {FOOTER_BUTTON, FOOTER_LINKS, HEADER_BUTTON, HEADER_LINKS, type SiteLink} from '../../../src/lib/siteLinks'
import {buttonLink, buttonProblem} from '../../../src/lib/button'
import {groupWorkByCategory} from '../../../src/lib/siteIndex'
import {DEFAULT_LEGAL_NAME, DEFAULT_SITE_NAME} from '../../../src/lib/meta'
import {Icon} from '../icons'
import {IconButton, RButton} from '../button'
import {Field} from '../pages/BlockFace'
import {useDrag} from '../useDrag'
import {Words} from './Words'
import {Item} from './Item'
import {SiteDraw} from './SiteDraw'
import {listOf, newKey, setField, setItem, setList, type Ctl} from './ctl'

/** an address outside: the social links and the form elsewhere are kept as web addresses (the schema's url) */
export const webAddress = (v: string): string | null => { const to = buttonLink(v); return to && /^https?:/i.test(to) ? to : null }
export const WEB = 'Paste a full address, starting with https://'

function Logo({ctl}: {ctl: Ctl}) {
  const picture = ctl.src(ctl.s.logo?.asset?._ref, 400)
  const name = ctl.s.siteTitle || DEFAULT_SITE_NAME
  return (
    <button type="button" data-rfocus data-logo aria-label="Logo" title="Logo" onClick={(e) => { e.stopPropagation(); ctl.choose('logo') }}
      style={{display: 'flex', alignItems: 'center', minWidth: 44, minHeight: 44, padding: 0, border: 0, background: 'none', cursor: 'pointer', font: 'inherit', color: 'inherit'}}>
      {picture ? <img src={picture} alt={name} draggable={false} /> : name}
    </button>
  )
}

/* one list of links, the header's row or the footer's Site column */
function Links({ctl, list, first, as}: {ctl: Ctl; list: 'headerLinks' | 'footerLinks'; first: SiteLink[]; as: 'span' | 'li'}) {
  const drag = useDrag(as === 'span' ? 'x' : 'y')
  const [fresh, setFresh] = useState('') // the one a plus just made: the cursor is in it
  const links = listOf(ctl.s, list, first)
  const set = (key: string, fields: {label?: string; link?: string}) => setItem(ctl, list, first.map((l) => ({...l, _type: 'siteLink'})), key, fields)
  const all = first.map((l) => ({...l, _type: 'siteLink'}))
  const add = () => {
    const _key = newKey()
    setList(ctl, list, all, (now) => [...now, {_type: 'siteLink', _key, label: '', link: ''}])
    ctl.pick({list, key: _key})
    setFresh(_key)
  }
  const plus = <IconButton icon="plus" label="Add a link" onPress={add} data-add={list} />
  return (
    <>
      {links.map((l: SiteLink) => (
        <Item key={l._key} ctl={ctl} list={list} first={all} item={l} drag={drag} as={as} style={as === 'span' ? {display: 'inline-block'} : undefined}
          fields={<Field name="link" say="Link" list="site-pages" value={l.link ?? ''} problem={buttonProblem} onFocus={() => {}} onDone={(v) => { if (!buttonProblem(v)) set(l._key, {link: buttonLink(v) ?? ''}) }} />}>
          <a>
            <Words label="Link words" value={l.label} blocked={drag.ended} typing={fresh === l._key} onTyping={(on) => { if (on) ctl.pick({list, key: l._key}); else if (fresh === l._key) setFresh('') }} onSave={(label) => set(l._key, {label})} />
          </a>
        </Item>
      ))}
      {as === 'li' ? <li>{plus}</li> : plus}
    </>
  )
}

export function Header({ctl}: {ctl: Ctl}) {
  return (
    <SiteDraw data-section="header">
      <header className="site-nav">
        <nav className="site-nav__inner">
          <span className="site-nav__brand"><Logo ctl={ctl} /></span>
          <div className="site-nav__links">
            <Links ctl={ctl} list="headerLinks" first={HEADER_LINKS} as="span" />
            <a className="site-nav__contact"><Words label="Header button" value={ctl.s.headerButton} fallback={HEADER_BUTTON} onSave={(v) => setField(ctl, 's', 'headerButton', v === HEADER_BUTTON ? '' : v)} /></a>
          </div>
        </nav>
      </header>
    </SiteDraw>
  )
}

function Social({ctl}: {ctl: Ctl}) {
  const drag = useDrag('x')
  const [fresh, setFresh] = useState('')
  const links = listOf(ctl.s, 'socialLinks')
  const add = () => {
    const _key = newKey()
    setList(ctl, 'socialLinks', [], (now) => [...now, {_key, platform: '', url: undefined}])
    ctl.pick({list: 'socialLinks', key: _key})
    setFresh(_key)
  }
  return (
    <ul className="site-footer__social">
      {links.map((l: any) => (
        <Item key={l._key} ctl={ctl} list="socialLinks" item={l} drag={drag} as="li"
          fields={<Field name="link" say="Link" value={l.url ?? ''} problem={(v) => (v.trim() && !webAddress(v) ? WEB : null)} onFocus={() => {}} onDone={(v) => { if (!v.trim() || webAddress(v)) setItem(ctl, 'socialLinks', [], l._key, {url: webAddress(v) ?? undefined}) }} />}
          buttons={<RButton data-main aria-pressed={!!l.primary} onClick={() => setItem(ctl, 'socialLinks', [], l._key, {primary: !l.primary})}>Main one</RButton>}>
          <a className="site-footer__social-link" data-primary={l.primary ? '' : undefined}>
            <Words label="Social link name" value={l.platform} blocked={drag.ended} typing={fresh === l._key} onTyping={(on) => { if (on) ctl.pick({list: 'socialLinks', key: l._key}); else if (fresh === l._key) setFresh('') }} onSave={(platform) => setItem(ctl, 'socialLinks', [], l._key, {platform})} />
          </a>
        </Item>
      ))}
      <li><IconButton icon="plus" label="Add a social link" onPress={add} data-add="socialLinks" /></li>
    </ul>
  )
}

export function Footer({ctl}: {ctl: Ctl}) {
  const work = groupWorkByCategory(ctl.pages.filter((p) => p._type === 'caseStudy' && p.pageType === 'Case Study').sort((a, b) => (a.title ?? '').localeCompare(b.title ?? '')))
  const [line, setLine] = useState(false)
  return (
    <SiteDraw data-section="footer">
      <footer className="site-footer" style={{marginTop: 0}}>
        <div className="wrap site-footer__top">
          <span className="site-footer__brand"><Logo ctl={ctl} /></span>
          <Social ctl={ctl} />
        </div>
        {ctl.s.footerText || line
          ? <div className="wrap site-footer__blurb"><Words label="Footer line" value={ctl.s.footerText} typing={line} onTyping={setLine} onSave={(v) => setField(ctl, 's', 'footerText', v)} /></div>
          : (
            <div className="wrap" style={{paddingBottom: 16}}>
              <button type="button" data-rfocus data-empty="footerText" aria-label="Add a line" title="Add a line" onClick={() => setLine(true)} style={{display: 'flex', alignItems: 'center', justifyContent: 'center', width: 'min(100%, 28ch)', height: 44, padding: 0, background: 'none', border: '2px dashed #8fa5e6', color: '#002885', cursor: 'pointer'}}><Icon name="text" size={20} /></button>
            </div>
          )}
        <div className="wrap site-footer__tray">
          <span className="button site-footer__cta"><Words label="Footer button" value={ctl.s.footerButton} fallback={FOOTER_BUTTON} onSave={(v) => setField(ctl, 's', 'footerButton', v === FOOTER_BUTTON ? '' : v)} /></span>
        </div>
        <nav className="wrap site-index">
          <div className="site-index__group">
            <div className="site-index__heading">Site</div>
            <ul className="site-index__list"><Links ctl={ctl} list="footerLinks" first={FOOTER_LINKS} as="li" /></ul>
          </div>
          {work.map((group) => (
            <div key={group.name} className="site-index__group" data-work>
              <div className="site-index__heading">{group.name}</div>
              <ul className="site-index__list">{group.items.map((i) => <li key={i.slug}><a>{i.title}</a></li>)}</ul>
            </div>
          ))}
        </nav>
        <div className="wrap site-footer__bottom">
          <div>&copy; {new Date().getFullYear()} <Words label="Company name" value={ctl.s.legalName} fallback={DEFAULT_LEGAL_NAME} onSave={(v) => setField(ctl, 's', 'legalName', v === DEFAULT_LEGAL_NAME ? '' : v)} />. All rights reserved.</div>
          <a href="/privacy-policy" onClick={(e) => e.preventDefault()}>Privacy Policy</a>
          <a href="/image-license-info" onClick={(e) => e.preventDefault()}>Image License</a>
        </div>
      </footer>
    </SiteDraw>
  )
}
