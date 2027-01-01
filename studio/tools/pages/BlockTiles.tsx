/*
  PAGES: a Mosaic and a Gather drawn on the page as the site draws them, with the site's own layout code. Their
  pictures are added, ordered, changed and taken out in the picture panel (Pictures, `list`).
*/
import {useEffect, useMemo, useState} from 'react'
import {useClient} from 'sanity'
import {mosaicLayout} from '../../../src/lib/layout/mosaic'
import {gatherLayout} from '../../../src/lib/gather'
import {gatherPiece, pieceImage} from '../../../src/lib/gatherPiece'
import {hotspotPosition, imageDimensions} from '../../../src/lib/assetSize'
import {Plus} from './Plus'
import {COLOR, NAVY, GUIDE} from '../look'

const BASE_BLUE = GUIDE

/** The two blocks that hold a list of pictures, and the field it is in. */
export const LIST_FIELD: Record<string, 'tiles' | 'pieces'> = {gridSection: 'tiles', gatherSection: 'pieces'}

/** The pieces the page's Gathers name, by id, read once each. */
export function usePieces(sections: any[]): Record<string, any> {
  const client = useClient({apiVersion: '2024-01-01'})
  const ids = useMemo(() => [...new Set(sections.flatMap((s: any) => (s?._type === 'gatherSection' ? (s.pieces ?? []).map((p: any) => p?._ref).filter(Boolean) : [])))].sort().join(), [sections])
  const [found, setFound] = useState<Record<string, any>>({})
  useEffect(() => {
    if (!ids) return
    let live = true
    Promise.resolve(client.fetch(`*[_id in $all]{..., "parent": parentBrand._ref}`, {all: ids.split(',')}))
      .then((rows: any) => { if (live) setFound((was) => ({...was, ...Object.fromEntries((rows ?? []).map((r: any) => [r._id, r]))})) }).catch(() => {})
    return () => { live = false }
  }, [client, ids])
  return found
}

const Empty = ({onAdd}: {onAdd?: () => void}) => (
  <div style={{width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: BASE_BLUE}}>
    {onAdd && <button type="button" data-tiles-add aria-label="Add pictures" onPointerDown={(e) => e.stopPropagation()} onClick={onAdd} style={{width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${NAVY}`, borderRadius: 0, background: COLOR.white, cursor: 'pointer'}}><Plus /></button>}
  </div>
)

const Tile = ({box, src, image, fit, pad = 0}: {box: {id: string; x: number; y: number; w: number; h: number}; src: string | null; image: any; fit: 'cover' | 'contain'; pad?: number}) => (
  <div data-tile={box.id} style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, padding: pad, boxSizing: 'border-box'}}>
    {src && <img src={src} alt="" draggable={false} style={{display: 'block', width: '100%', height: '100%', objectFit: fit, objectPosition: hotspotPosition(image)}} />}
  </div>
)

export function MosaicFace({item, width, height, phone, src, onAdd}: {item: any; width: number; height: number; phone: boolean; src: (ref: unknown, w: number) => string | null; onAdd?: () => void}) {
  const tiles: any[] = (item.tiles ?? []).filter((t: any) => t?.image?.asset?._ref)
  if (!tiles.length) return <Empty onAdd={onAdd} />
  const boxes = mosaicLayout(tiles.map((t) => { const d = imageDimensions(t.image); return {id: t._key, aspect: d ? d.width / d.height : 1} }), {width, height, phone})
  return (
    <div data-mosaic-face style={{position: 'relative', width: '100%', height: '100%'}}>
      {boxes.map((b) => { const t = tiles.find((x) => x._key === b.id); return <Tile key={b.id} box={b} image={t.image} src={src(t.image.asset._ref, 800)} fit="cover" /> })}
    </div>
  )
}

export function GatherFace({item, pieces, width, viewportH, phone, src, onAdd, onTall}: {item: any; pieces: Record<string, any>; width: number; viewportH: number; phone: boolean; src: (ref: unknown, w: number) => string | null; onAdd?: () => void; onTall: (h: number) => void}) {
  const chosen: any[] = (item.pieces ?? []).map((r: any) => pieces[r?._ref]).filter((p: any) => pieceImage(p)?.asset?._ref)
  const side = item.side === 'right' ? 'right' : 'left'
  /* 4: the site's room round each piece (.gather-block__tile) */
  const laid = chosen.length ? gatherLayout(chosen.map(gatherPiece), {width, phone, pad: 4, viewportH, anchor: item.openFirst !== false ? chosen[0]._id : null, side}) : null
  const height = laid ? Math.round(laid.height) : 0
  useEffect(() => { if (height) onTall(height) })
  if (!laid) return <Empty onAdd={(item.pieces ?? []).length ? undefined : onAdd} />
  return (
    <div data-gather-face style={{position: 'relative', width: '100%', height: '100%'}}>
      {laid.boxes.map((b) => { const image = pieceImage(chosen.find((x) => x._id === b.id)); return <Tile key={b.id} box={b} pad={4} image={image} src={src(image.asset._ref, 800)} fit={b.fit === 'contain' ? 'contain' : 'cover'} /> })}
    </div>
  )
}
