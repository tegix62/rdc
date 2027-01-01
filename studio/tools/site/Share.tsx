/*
  What the site is called, and how it shows where it is shared: a browser tab, a search result, a link's preview card.
  Then the facts a search engine is told that no page shows.
*/
import {DEFAULT_SITE_NAME} from '../../../src/lib/meta'
import {Icon} from '../icons'
import {Field} from '../pages/BlockFace'
import {COLOR, INK, LABEL, NAVY, FAINT} from '../look'
import {Words} from './Words'
import {setField, type Ctl} from './ctl'

const HOST = 'rumeaudesign.co'
const HEAD = '"Inter Tight Variable", "Inter Tight", sans-serif'
const BODY = '"Gothic A1", sans-serif'
const DASHED = {background: 'none', border: `2px dashed ${FAINT}`, color: NAVY} as const
const PLAIN_FIELDS: [string, string][] = [['founderName', 'Founder'], ['founderRole', 'Role'], ['locality', 'Town or state'], ['areaServed', 'Area served'], ['metaPixelId', 'Meta pixel']]
const digits = (v: string) => (v.trim() && !/^\d{8,20}$/.test(v.trim()) ? 'Just the digits' : null)

export function Share({ctl}: {ctl: Ctl}) {
  const icon = ctl.src(ctl.s.favicon?.asset?._ref, 64)
  const card = ctl.src(ctl.s.socialImage?.asset?._ref, 800)
  const logo = ctl.src(ctl.s.logo?.asset?._ref, 800)
  const name = ctl.s.siteTitle?.trim() || DEFAULT_SITE_NAME
  const tagline: string = ctl.s.tagline?.trim() ?? ''
  const nameWords = <Words label="Site name" value={ctl.s.siteTitle} fallback={DEFAULT_SITE_NAME} onSave={(v) => setField(ctl, 's', 'siteTitle', v === DEFAULT_SITE_NAME ? '' : v)} />
  const favicon = (size: number) => (
    <button type="button" data-rfocus data-picture-of="favicon" aria-label="Icon" title="Icon" onClick={() => ctl.choose('favicon')} style={{flex: 'none', width: 44, height: 44, padding: 0, border: 0, background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'}}>
      {icon ? <img src={icon} alt="" style={{width: size, height: size}} /> : <span style={{...DASHED, width: size, height: size, boxSizing: 'border-box'}} />}
    </button>
  )
  return (
    <div style={{maxWidth: 560, margin: '0 auto', padding: '0 16px'}}>
      <div style={LABEL}>For search and sharing</div>
      <div data-tab style={{display: 'flex', alignItems: 'center', gap: 4, marginTop: 12, width: 'min(100%, 300px)', minHeight: 44, paddingRight: 12, boxSizing: 'border-box', border: `1px solid ${INK}`, borderBottom: 0, font: `400 14px/20px ${BODY}`, color: INK}}>
        {favicon(16)}
        <span style={{flex: 1, minWidth: 0, overflowWrap: 'anywhere'}}>{nameWords}</span>
        <Icon name="close" size={14} />
      </div>
      <div data-result-line style={{borderTop: `1px solid ${INK}`, padding: '12px 0', font: `400 14px/20px ${BODY}`, color: INK, overflowWrap: 'anywhere'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 4, marginLeft: -12}}>{favicon(20)}<span>{name}<br />{HOST}</span></div>
        <div style={{font: `700 20px/28px ${HEAD}`, color: NAVY, marginTop: 8}}>{nameWords}</div>
        <div style={{marginTop: 8}}><Words label="One line about the site" value={ctl.s.tagline} onSave={(v) => setField(ctl, 's', 'tagline', v)} /></div>
      </div>
      <div data-card style={{border: `1px solid ${INK}`, marginTop: 12, font: `400 14px/20px ${BODY}`, color: INK, overflowWrap: 'anywhere'}}>
        <button type="button" data-rfocus data-picture-of="socialImage" aria-label="Share picture" title="Share picture" onClick={() => ctl.choose('socialImage')} style={{display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', aspectRatio: '1200 / 630', padding: 0, border: 0, borderBottom: `1px solid ${INK}`, background: COLOR.white, cursor: 'pointer', overflow: 'hidden'}}>
          {/* with none, the site shares the logo on white */}
          {card ? <img src={card} alt="" style={{width: '100%', height: '100%', objectFit: 'cover'}} /> : logo ? <img src={logo} alt="" style={{width: '100%', height: '100%', objectFit: 'contain'}} /> : <span style={{...DASHED, width: 80, height: 48}} />}
        </button>
        <div style={{padding: 12}}>
          <div>{HOST}</div>
          <div style={{font: `700 16px/24px ${HEAD}`}}>{name}</div>
          {tagline && <div>{tagline}</div>}
        </div>
      </div>
      {PLAIN_FIELDS.map(([field, title]) => (
        <div key={field} data-plain-field={field} style={{marginTop: 16}}>
          <div style={{...LABEL, marginBottom: 4}}>{title}</div>
          <Field named name={field} words={field !== 'metaPixelId'} say={title} value={ctl.s[field] ?? ''} problem={field === 'metaPixelId' ? digits : () => null} onFocus={() => {}}
            onDone={(v) => { if (field !== 'metaPixelId' || !digits(v)) setField(ctl, 's', field, v.trim()) }} />
        </div>
      ))}
    </div>
  )
}
