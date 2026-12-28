/*
  What the composer says about each kind of block: its name, what it holds right
  now (so an empty block can say "empty, not shown") and a one-line summary.
  Pure: no React, no network.
*/
import {REPEATABLE, type BlockSpec, type BlockType} from '../../../src/lib/rooms/deck/blocks.ts'
import type {DeckRoom, DeckUpdate} from '../../../src/lib/rooms/deck/types'

export const BLOCK_NAME: Record<BlockType, string> = {
  cover: 'Cover',
  words: 'Your words',
  note: 'Text',
  video: 'Video',
  set: 'Sketches',
  board: 'Mood board',
  quote: 'Their quote',
  media: 'Sketches shown large',
  questions: 'Questions',
  asked: 'What they asked',
  agreed: 'Already agreed',
  progress: 'Where we are',
  next: 'What happens next',
  files: 'Final files',
  ask: 'Review and referral',
  newpage: 'New page',
  pictures: 'Image',
}

/*
  What the plus offers (Chris, 28 Dec): the plain things first, then what comes from the room. One choice can stand for
  more than one kind of block: Text is Your words when they are gone and a text block after that; Image is Sketches, then
  one more group of pictures each time.
*/
export type AddId = 'text' | 'image' | 'video' | 'question' | 'files' | 'newpage' | 'quote' | 'decided' | 'progress' | 'ask'
const FROM_ROOM = 'From the room'
export const ADD_MENU: {id: AddId; label: string; group?: string}[] = [
  {id: 'text', label: 'Text'}, {id: 'image', label: 'Image'}, {id: 'video', label: 'Video'},
  {id: 'question', label: 'Question'}, {id: 'files', label: 'Files'}, {id: 'newpage', label: 'New page'},
  {id: 'quote', label: 'Their quote', group: FROM_ROOM}, {id: 'decided', label: 'Asked and agreed', group: FROM_ROOM},
  {id: 'progress', label: 'Where we are', group: FROM_ROOM}, {id: 'ask', label: 'Review and referral', group: FROM_ROOM},
]

/** The kinds of block a choice stands for, in this running order. */
export function choiceTypes(id: AddId, blocks: BlockSpec[]): BlockType[] {
  const has = (t: BlockType) => blocks.some((b) => b.type === t)
  switch (id) {
    case 'text': return [has('words') ? 'note' : 'words']
    case 'image': return [has('set') ? 'pictures' : 'set']
    case 'question': return ['questions']
    case 'decided': return ['asked', 'agreed']
    case 'video': case 'files': case 'newpage': case 'quote': case 'progress': case 'ask': return [id]
  }
}

/** The choices that would add something: a kind that appears once and is already listed is left out. */
export const addable = (blocks: BlockSpec[], hidden: Set<string>) => ADD_MENU.filter((c) => choiceTypes(c.id, blocks).some((t) => REPEATABLE.includes(t) || !blocks.some((b) => b.type === t && !hidden.has(b.id))))

/** Blocks the form always shows, even before they hold anything: where an update starts. Every other block comes in with Add. */
export const ALWAYS: BlockType[] = ['words', 'set']

/** Blocks that arrange the page rather than show anything: never "empty". */
const STRUCTURE: BlockType[] = ['cover', 'newpage', 'progress']

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The sketches that groups of pictures hold: the set leaves them out. */
const grouped = (u: DeckUpdate) => new Set((u.blocks ?? []).flatMap((b) => (b.type === 'pictures' ? b.items ?? [] : [])))

/** How much the block shows now: a count, or 0 when it would be left out of the room. */
export function holds(b: BlockSpec, u: DeckUpdate, room: DeckRoom): number {
  switch (b.type) {
    case 'words': return u.words.length
    case 'note': return b.text?.trim() ? 1 : 0
    case 'next': return u.next?.trim() ? 1 : 0
    case 'video': return u.loom ? 1 : 0
    case 'set': return u.setSource === 'board' ? room.board.length : u.items.filter((i) => (i.kind === 'sketch' || i.kind === 'image') && !grouped(u).has(i.id!)).length
    case 'pictures': return u.items.filter((i) => b.items?.includes(i.id!)).length
    case 'board': return u.board?.length ?? 0
    case 'media': return u.items.length
    case 'quote': return u.quote ? 1 : 0
    case 'questions': return u.questions.length
    case 'asked': return u.asked.length
    case 'agreed': return u.agreed.length
    case 'files': return room.files.length
    case 'ask': return room.ask ? 1 : 0
    default: return STRUCTURE.includes(b.type) ? 1 : 0
  }
}

export const isEmpty = (b: BlockSpec, u: DeckUpdate, room: DeckRoom) => !STRUCTURE.includes(b.type) && holds(b, u, room) === 0

/** The first words, whole ones only. */
const start = (s?: string | null) => !s ? '' : s.length <= 60 ? s : s.slice(0, 61).replace(/\s+\S*$/, '').slice(0, 60)

export function summary(b: BlockSpec, u: DeckUpdate, room: DeckRoom): string {
  switch (b.type) {
    case 'words': return start(u.words[0])
    case 'note': return b.heading?.trim() || start(b.text?.trim())
    case 'next': return start(u.next)
    case 'video': return u.loom?.caption ?? (u.loom ? 'a video' : '')
    case 'set': return u.setSource === 'board' ? plural(room.board.length, 'moodboard piece') : plural(holds(b, u, room), 'sketch', 'sketches')
    case 'board': return plural(holds(b, u, room), 'piece')
    case 'pictures': return plural(holds(b, u, room), 'picture')
    case 'media': return u.settings.inside === 'large' ? 'off, every sketch is large already' : 'a few'
    case 'quote': return start(u.quote?.body)
    case 'questions': return plural(u.questions.length, 'question')
    case 'asked': return plural(u.asked.length, 'request')
    case 'agreed': return plural(u.agreed.length, 'decision')
    case 'files': return plural(room.files.length, 'file')
    default: return ''
  }
}

/** The label key's name in the form, in the words Chris uses for the thing. */
export const FIELD_NAME: Record<string, string> = {
  yes: 'Yes button',
  no: 'No button',
  questionsOne: 'Heading, one question',
  questionsMany: 'Heading, several questions',
  youSaidYes: 'After they say yes',
  youSaidNo: 'After they say no',
  change: 'Change link',
  startHere: 'Prompt above the video',
  tapToEnlarge: 'Prompt under the sketches',
  contractSign: 'Link to sign the contract',
  contractWaiting: 'Note beside it while unsigned',
  contractSigned: 'Once signed ({date})',
  yourPicks: 'Heading for their picks',
  yourNotes: 'Heading for notes on other sketches',
  sendPicks: 'Send-picks button',
  sendNotes: 'The button when there are only notes',
  picksSent: 'Tag after sending',
  youAsked: 'Heading for what they asked',
  agreed: 'Heading for what is agreed',
  whereWeAre: 'Heading for progress',
  stepOf: 'The step line',
  done: 'Tag for a finished step',
  now: 'Tag for the current step',
  next: 'Heading for what happens next',
  files: 'Heading for the files',
  boardTitle: 'Heading for the mood board',
  pay: 'Pay button',
  paid: 'Once paid ({date})',
  downloadAll: 'Download-everything button',
  review: 'Review button',
  refer: 'Referral button',
  referName: 'Referral, first box',
  referContact: 'Referral, second box',
  message: 'Message box in the Menu',
  messageSent: 'After they send a message',
}

/** A new block of this type for the end of a running order, with an id no other block there uses. */
export function newBlock(blocks: BlockSpec[], type: BlockType): BlockSpec {
  const n = Math.max(0, ...blocks.map((b) => Number(b.id.replace(/\D/g, '')) || 0)) + 1
  return {id: `b${n}`, type, ...(type === 'note' ? {heading: '', text: ''} : {})}
}

/** The order with a Sketches block in it: as it is when there is one, else a new one before the closing pieces (questions, next steps, files). */
export function withSketchesBlock(blocks: BlockSpec[]): BlockSpec[] {
  if (blocks.some((b) => b.type === 'set')) return blocks
  const at = blocks.findIndex((b) => ['questions', 'asked', 'agreed', 'progress', 'next', 'files', 'ask'].includes(b.type))
  const b = newBlock(blocks, 'set')
  return at < 0 ? [...blocks, b] : [...blocks.slice(0, at), b, ...blocks.slice(at)]
}

/** What a word is called in a form: Chris's name for it, else the key spelled out ("tellMe" -> "Tell me"). */
export const fieldName = (key: string) => FIELD_NAME[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())

/**
 * The running order after moving block `id` to the place of the row at index `to`. The cover (index 0) never moves and
 * nothing goes above it. Returns the same array when nothing changes, so a caller can skip the save.
 */
export function moveBlock(blocks: BlockSpec[], id: string, to: number): BlockSpec[] {
  const from = blocks.findIndex((b) => b.id === id)
  if (from < 1 || to < 0) return blocks
  const next = [...blocks]
  const [b] = next.splice(from, 1)
  next.splice(Math.max(1, to), 0, b)
  return next.some((x, i) => x !== blocks[i]) ? next : blocks
}
