/*
  The client results shown on the portfolio (`proofStats`), each drawn as its tile is there
  (src/components/portfolio/LandsView.astro) and typed where it stands, with its case study under it.
*/
import {useState} from 'react'
import {IconButton} from '../button'
import {INK, LABEL} from '../look'
import {useDrag} from '../useDrag'
import {Words} from './Words'
import {Item} from './Item'
import {SiteDraw} from './SiteDraw'
import {listOf, newKey, setItem, setList, type Ctl} from './ctl'

export function Results({ctl}: {ctl: Ctl}) {
  const drag = useDrag()
  const [fresh, setFresh] = useState('')
  const list = listOf(ctl.s, 'proofStats')
  const studies = ctl.pages.filter((p) => p._type === 'caseStudy' && p.pageType === 'Case Study').sort((a, b) => (a.title ?? '').localeCompare(b.title ?? ''))
  const add = () => {
    const _key = newKey()
    setList(ctl, 'proofStats', [], (now) => [...now, {_key, stat: '', rest: '', name: '', org: '', href: ''}])
    ctl.pick({list: 'proofStats', key: _key})
    setFresh(_key)
  }
  return (
    <div style={{maxWidth: 560, margin: '0 auto', padding: '0 16px'}}>
      <div style={LABEL}>Results</div>
      <div style={{display: 'flex', flexDirection: 'column', gap: 24, marginTop: 12}}>
        {list.map((r: any) => {
          /* as LandsView draws them: the number large, the stat's other words at the start of the sentence, in lower case */
          const [num = '', ...more] = String(r.stat ?? '').trim().split(' ')
          const lower = more.map((w) => (/^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase())).join(' ')
          const set = (field: string, v: string) => {
            /* the sentence may begin with the space that parts it from the number */
            const gap = field === 'rest' && v && (!r.rest || r.rest.startsWith(' ')) ? ' ' : ''
            setItem(ctl, 'proofStats', [], r._key, {[field]: field === 'stat' ? [v, ...more].join(' ').trim() : gap + v})
          }
          const words = (field: string, label: string, shown?: string, extra?: object) => (
            <Words label={label} value={field === 'stat' ? num : r[field]} shown={shown} blocked={drag.ended} onSave={(v) => set(field, v)}
              onTyping={(on) => { if (on) ctl.pick({list: 'proofStats', key: r._key}); else if (fresh === r._key) setFresh('') }} {...extra} />
          )
          const href = String(r.href ?? '')
          return (
            <Item key={r._key} ctl={ctl} list="proofStats" item={r} drag={drag}>
              <SiteDraw>
                <div className="wd-piece--result">
                  <div className="wd-frame" style={{height: 232}}>
                    <div className="wd-result" style={{height: '100%'}}>
                      <span className="wd-result__top">
                        <span className="wd-result__stat">{words('stat', 'Number', undefined, {typing: fresh === r._key})}</span>
                        <span className="wd-result__rest">{lower && <>{lower} </>}{words('rest', 'Sentence', undefined, {style: {display: 'inline'}})}</span>
                      </span>
                      <span className="wd-result__foot"><span className="wd-result__who">{words('name', 'Who said it')}, {words('org', 'Their company')}</span></span>
                    </div>
                  </div>
                </div>
              </SiteDraw>
              <select data-study aria-label="Case study" value={href} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => setItem(ctl, 'proofStats', [], r._key, {href: e.target.value})}
                style={{display: 'block', width: '100%', height: 44, marginTop: 8, padding: '0 10px', boxSizing: 'border-box', background: '#fff', color: INK, border: href ? `1px solid ${INK}` : '2px dashed #8fa5e6', borderRadius: 0, font: '400 16px "Gothic A1", sans-serif'}}>
                <option value="">Case study</option>
                {studies.map((s) => <option key={s.slug} value={`/work/${s.slug}`}>{s.title}</option>)}
                {href && !studies.some((s) => `/work/${s.slug}` === href) && <option value={href}>{href}</option>}
              </select>
            </Item>
          )
        })}
      </div>
      <div style={{marginTop: 8, marginLeft: -10}}><IconButton icon="plus" label="Add a result" onPress={add} data-add="proofStats" /></div>
    </div>
  )
}
