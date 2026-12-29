/*
  PAGES: the Work block, drawn as the site does (WorkGrid.astro): its heading and one row of the Homepage picks.
  Which pieces show is chosen once, in Studio's settings (Homepage picks), for Home and for every Work block.
*/
import {useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {treatmentOf} from '../../../src/lib/tiles'
import {WORK_GAP, WORK_HEADING, workRow} from '../../../src/lib/workRow'
import {NAVY} from '../look'
import {refSize} from '../../../src/lib/assetSize'


export function WorkFace({item, columns, src}: {item: any; columns: number; src: (ref: unknown) => string | null}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [picks, setPicks] = useState<any[]>([])
  useEffect(() => {
    let live = true
    Promise.resolve(client.fetch(`*[_type == "siteSettings"][0].featuredWork[]->{_id, heroTile, tileTreatment, assetType, thumbnail, mainImage}`))
      .then((rows: any) => { if (live && Array.isArray(rows)) setPicks(rows.map((r) => r && {...r, ref: r.thumbnail?.asset?._ref ?? r.mainImage?.asset?._ref}).filter((r) => r?.ref)) }).catch(() => {})
    return () => { live = false }
  }, [client])
  const head = {font: '700 16px/22px "Inter Tight Variable", "Inter Tight", sans-serif', color: NAVY} as const
  return (
    <div data-work-face style={{background: '#fff', height: '100%', overflow: 'hidden'}}>
      <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: 16}}><span style={head}>{item.heading || WORK_HEADING}</span><span style={{...head, letterSpacing: '0.08em'}}>All work →</span></div>
      <div style={{display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: WORK_GAP}}>
        {workRow(picks).map((p) => {
          const m = refSize(p.ref)
          const whole = !p.heroTile && (treatmentOf(p) === 'mark' || (!!m && m.width >= m.height * 2))
          return <img key={p._id} data-work-pick src={src(p.ref) ?? undefined} alt="" draggable={false} style={{display: 'block', width: '100%', boxSizing: 'border-box', aspectRatio: p.heroTile ? '3 / 2' : '1', gridColumn: p.heroTile ? 'span 2' : undefined, objectFit: whole ? 'contain' : 'cover', padding: whole ? '8%' : 0}} />
        })}
      </div>
    </div>
  )
}
