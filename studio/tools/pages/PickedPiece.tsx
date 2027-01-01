/*
  PAGES: a picked piece's buttons, the same on a page and on a post (on the piece on a computer, in the bar at the bottom of
  a phone), and the fields of a Button, an Embed or a video under it. What each canvas passes is what that piece has.
*/
import type {ComponentProps, ReactNode} from 'react'
import {IconButton} from '../button'
import {BlockFields} from './BlockFace'
import {CaseLink} from './CaseLink'
import {RowShape} from './RowShape'
import type {RowShapeProps} from './RowShape'
import type {CaseLinkProps} from './CaseLink'
import {KeyboardDown, RemoveButton} from './PhoneChrome'
import {WordTools} from './TypeWords'
import {captionWords} from '../../../src/lib/builder/rows'
import {VideoSettings} from './VideoSettings'

export function PickButtons({video, onPicture, onEdit, settings, onWords, words, keyboard, onCaption, onHeading, link, rowShape, onRemove}: {
  video?: ComponentProps<typeof VideoSettings>
  onPicture?: () => void
  /** Edit: a picture's or a block's form. */
  onEdit?: () => void
  /** a row's width and panel */
  settings?: ReactNode
  /** Edit: the cursor into the words. */
  onWords?: () => void
  /** Words are typed in: Bold and the rest, and `onAdd`, the plus; a caption has `linkOnly`. */
  words?: {onAdd?: () => void; linkOnly?: boolean}
  /** A picture with no caption yet, and its row with no heading: the cursor into a new one. */
  onCaption?: () => void
  onHeading?: () => void
  /** A picture's link to a case study; `of`: which picture's, so another's list starts shut. */
  link?: CaseLinkProps & {of: string}
  /** A picture row's way of sharing its width; `of`: which row's. */
  rowShape?: RowShapeProps & {of: string}
  keyboard?: boolean
  onRemove?: () => void
}) {
  return (
    <>
      {video && <VideoSettings {...video} />}
      {onPicture && <IconButton icon="picture" label="Change image" onPress={onPicture} data-change-image="" />}
      {onCaption && <IconButton icon="caption" label="Caption" onPress={onCaption} data-bar-caption="" />}
      {onHeading && <IconButton icon="heading" label="Heading" onPress={onHeading} data-bar-heading="" />}
      {link && <CaseLink key={link.of} value={link.value} self={link.self} onSet={link.onSet} />}
      {rowShape && <RowShape key={rowShape.of} layout={rowShape.layout} shape={rowShape.shape} onSet={rowShape.onSet} />}
      {onEdit && <IconButton icon="edit" label="Edit" onPress={onEdit} data-bar-edit="" />}
      {settings}
      {onWords && <IconButton icon="edit" label="Edit" onPress={onWords} data-bar-edit="" />}
      {words && <WordTools {...words} />}
      {keyboard && <KeyboardDown />}
      {onRemove && <RemoveButton onPress={onRemove} />}
    </>
  )
}

/**
 * What a picture row gives its picked piece, on a page and on a post: Caption and Heading where there is none, a video's
 * settings, a picture's case study link and the row's shape. `row`: the row itself. `caption`, `link` and `video`: which
 * of its pictures each is for (a page: the picked one; a post picks the whole row, so the one pressed).
 */
export function rowButtons({row, caption, link, video, phone, self, type, set, shape, ask}: {
  row: any
  caption?: any
  link?: any
  video?: any
  phone: boolean
  self?: string
  /** The cursor into the heading (`item` null) or a picture's caption. */
  type: (item: string | null) => void
  set: (item: string, field: string, value: unknown) => void
  shape: (field: 'rowLayout' | 'cellShape', value: string) => void
  /** The picture chooser, for a video's poster or another video. */
  ask: (item: string, what: 'poster' | 'video') => void
}): Pick<ComponentProps<typeof PickButtons>, 'onCaption' | 'onHeading' | 'video' | 'link' | 'rowShape'> {
  if (!row) return {}
  return {
    onCaption: caption && (caption.image?.asset || caption._type === 'mediaVideo') && !captionWords(caption.caption) ? () => type(caption._key) : undefined,
    onHeading: !row.heading ? () => type(null) : undefined,
    video: video ? {phone, item: video, onSet: (f: string, v: unknown) => set(video._key, f, v), onPoster: () => ask(video._key, 'poster'), onChange: () => ask(video._key, 'video')} : undefined,
    link: link?._type === 'mediaImage' && link.image?.asset ? {of: link._key, value: link.linkTo?._ref, self, onSet: (v) => set(link._key, 'linkTo', v)} : undefined,
    rowShape: {of: row._key, layout: row.rowLayout, shape: row.cellShape, onSet: shape},
  }
}

/** Where the fields go: under the piece (`left`, `bottom`, on a page `pageW` wide), and under its buttons when they are there too. */
export function underPiece(left: number, bottom: number, pageW: number, barUnder: boolean) {
  const width = Math.min(360, pageW - 16)
  return {x: Math.max(8, Math.min(left, pageW - width - 8)), y: Math.round(bottom + 8 + (barUnder ? 48 : 0)), width}
}

/** The fields under a picked Button, Embed or video. `video`: the video in `piece`'s row; its fields change that item of the row. */
export function PieceFields({piece, video, onPiece, ...fields}: Omit<ComponentProps<typeof BlockFields>, 'item' | 'onChange'> & {piece: any; video?: any; onPiece: (next: any) => void}) {
  return <BlockFields key={(video ?? piece)._key} item={video ?? piece} {...fields}
    onChange={(next) => onPiece(video ? {...piece, items: piece.items.map((i: any) => (i._key === next._key ? next : i))} : next)} />
}
