/*
  Editing the phone's own layout by touching the Phone preview: which blocks are on the phone (in order), and moving one
  before or after another in the running order. Pure. The cover always stays first.
*/
import {wordsOnCover, type BlockSpec} from '../../../src/lib/rooms/deck/blocks.ts'
import type {Block} from '../../../src/lib/rooms/deck/types.ts'

/** The ids of the blocks the phone shows, top to bottom (the end mark has none). */
export const visibleBlockIds = (order: Block[]): string[] => order.map((b) => b.id).filter((id): id is string => typeof id === 'string')

/** `id` goes before or after `targetId` in the running order. Nothing moves above the cover, or when an id is not there. */
export function moveRelative(blocks: BlockSpec[], id: string, targetId: string, where: 'before' | 'after'): BlockSpec[] {
  if (id === targetId) return blocks
  const moving = blocks.find((b) => b.id === id)
  const target = blocks.find((b) => b.id === targetId)
  if (!moving || !target) return blocks
  if (moving.type === 'cover') return blocks
  const rest = blocks.filter((b) => b.id !== id)
  let at = rest.findIndex((b) => b.id === targetId) + (where === 'after' ? 1 : 0)
  const cover = rest.findIndex((b) => b.type === 'cover')
  if (cover >= 0 && at <= cover) at = cover + 1 // the cover stays on top
  const out = [...rest.slice(0, at), moving, ...rest.slice(at)]
  // the opening words ride the cover only while nothing but the cover, a video, files or questions comes before them: a move
  // that would put a block in front of them (and so make them a block of their own) lands behind them instead
  if (wordsOnCover(blocks) && !wordsOnCover(out)) {
    const words = rest.findIndex((b) => b.type === 'words')
    if (words < 0) return blocks
    return [...rest.slice(0, words + 1), moving, ...rest.slice(words + 1)]
  }
  return out
}
