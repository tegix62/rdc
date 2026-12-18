/*
  Editing the phone's own layout by touching the Phone preview: which blocks are on the phone (in order), and moving one
  before or after another in the running order. Pure. The cover always stays first.
*/
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks.ts'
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
  return [...rest.slice(0, at), moving, ...rest.slice(at)]
}
