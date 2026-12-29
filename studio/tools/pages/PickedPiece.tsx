/*
  PAGES: a picked piece's buttons, the same on a page and on a post (on the piece on a computer, in the bar at the bottom of
  a phone), and the fields of a Button, an Embed or a video under it. What each canvas passes is what that piece has.
*/
import type {ComponentProps, ReactNode} from 'react'
import {IconButton} from '../button'
import {BlockFields} from './BlockFace'
import {KeyboardDown, RemoveButton} from './PhoneChrome'
import {WordTools} from './TypeWords'
import {VideoSettings} from './VideoSettings'

export function PickButtons({video, onPicture, onEdit, settings, onWords, words, keyboard, onRemove}: {
  video?: ComponentProps<typeof VideoSettings>
  onPicture?: () => void
  /** Edit: a picture's or a block's form. */
  onEdit?: () => void
  /** a row's width and panel */
  settings?: ReactNode
  /** Edit: the cursor into the words. */
  onWords?: () => void
  /** Words are typed in: Bold and the rest, and `onAdd`, the plus. */
  words?: {onAdd?: () => void}
  keyboard?: boolean
  onRemove?: () => void
}) {
  return (
    <>
      {video && <VideoSettings {...video} />}
      {onPicture && <IconButton icon="picture" label="Change image" onPress={onPicture} data-change-image="" />}
      {onEdit && <IconButton icon="edit" label="Edit" onPress={onEdit} data-bar-edit="" />}
      {settings}
      {onWords && <IconButton icon="edit" label="Edit" onPress={onWords} data-bar-edit="" />}
      {words && <WordTools {...words} />}
      {keyboard && <KeyboardDown />}
      {onRemove && <RemoveButton onPress={onRemove} />}
    </>
  )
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
