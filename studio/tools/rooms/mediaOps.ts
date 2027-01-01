/* Which pictures each Media holds, changed (the first holds whatever no other lists: deck/blocks.ts). Pure. */
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks.ts'

const sorted = (ns: number[]) => [...new Set(ns)].sort((a, b) => a - b)

/** The pictures numbered `numbers` go to the Media `to`, out of whichever held them. */
export function moveToMedia(blocks: BlockSpec[], numbers: number[], to: string): BlockSpec[] {
  return blocks.map((b) => (b.type === 'set' && b.items ? {...b, items: b.id === to ? sorted([...b.items, ...numbers]) : b.items.filter((n) => !numbers.includes(n))} : b))
}

/** A sent update's order as the client has it (`sent`), with `numbers` in the Media `id`: one not sent yet goes in where it stands here (`mine`). */
export function holdIn(sent: BlockSpec[], mine: BlockSpec[], id: string, numbers: number[]): BlockSpec[] {
  if (sent.some((b) => b.id === id)) return moveToMedia(sent, numbers, id)
  const i = mine.findIndex((b) => b.id === id)
  if (i < 0) return sent
  const before = mine.slice(0, i).reverse().find((b) => sent.some((x) => x.id === b.id))
  const at = before ? sent.findIndex((b) => b.id === before.id) + 1 : sent.length
  return [...sent.slice(0, at), {...mine[i], items: sorted(numbers)}, ...sent.slice(at)]
}
