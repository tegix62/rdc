/*
  What the gather is told about one piece of a Gather block, read the same way by the site (GatherBlock.astro)
  and by Pages (BlockTiles.tsx), so the two lay it out alike. `p.parent`: the id of the project it belongs to.
*/
import type {GatherPiece} from './gather'
import {imageDimensions, hasAsset} from './assetSize'
import {stripStegaKey} from './stega'
import {merchPlacement} from './tiles'

export const pieceImage = (p: any) => (hasAsset(p?.thumbnail) ? p.thumbnail : p?.mainImage)

export function gatherPiece(p: any): GatherPiece {
  const dims = imageDimensions(pieceImage(p))
  const aspect = dims ? dims.width / dims.height : 1
  const kind = stripStegaKey(p.category) === 'Merch & Apparel' ? 'merch' : stripStegaKey(p.tileTreatment) === 'mark' || aspect >= 2 ? 'mark' : 'other'
  return {id: p._id, aspect, kind, clear: kind === 'merch' && merchPlacement(p) === 'lead', group: stripStegaKey(p.subBrand)?.toLowerCase() || undefined, parent: p.parent || undefined}
}
