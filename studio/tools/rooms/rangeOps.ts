/*
  Editor tools for long sketch sets (spec section 7): which numbers a typed range means ("40 to 60", "5-7, 10"), and the
  new order after moving or reversing a selection. Pure: the screen turns the result into the order call.
*/

/** The sketch numbers a typed selection names, in order, once each, kept to the set's own range. */
export function parseNumbers(text: string, min: number, max: number): number[] {
  const out = new Set<number>();
  for (const part of text.split(/[,;]/)) {
    const m = part.trim().match(/^(\d+)(?:\s*(?:to|-|–)\s*(\d+))?$/i);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] == null ? a : Number(m[2]);
    for (let n = Math.max(min, Math.min(a, b)); n <= Math.min(max, Math.max(a, b)); n++) out.add(n);
  }
  return [...out].sort((x, y) => x - y);
}

/** `order` is the item ids in sketch order. The selected ones (kept in their current order) go to the front, the end, or start at a 1-based position. */
export function moveTo(order: number[], selected: number[], to: 'front' | 'end' | number): number[] {
  const pick = new Set(selected);
  const moving = order.filter((id) => pick.has(id));
  if (!moving.length) return order;
  const rest = order.filter((id) => !pick.has(id));
  const at = to === 'front' ? 0 : to === 'end' ? rest.length : Math.max(0, Math.min(rest.length, Math.floor(to) - 1));
  return [...rest.slice(0, at), ...moving, ...rest.slice(at)];
}

/** The selected sketches swap places end for end; everything else stays where it is. */
export function reverseSelected(order: number[], selected: number[]): number[] {
  const pick = new Set(selected);
  const slots = order.map((id, i) => (pick.has(id) ? i : -1)).filter((i) => i >= 0);
  const ids = slots.map((i) => order[i]).reverse();
  const out = [...order];
  slots.forEach((slot, k) => { out[slot] = ids[k]; });
  return out;
}

/** The whole update's order with one Media's pictures in a new order: every other picture keeps its place, so its number. */
export function inSlots(all: {id: number; number: number}[], mine: number[]): number[] {
  const left = [...mine];
  return [...all].sort((a, b) => a.number - b.number).map((i) => (mine.includes(i.id) ? left.shift()! : i.id));
}
