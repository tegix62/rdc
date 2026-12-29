/* What the composer's files share: what it gets from the Rooms tool, and what the server sends it. */
import type {BlockSpec} from '../../../../src/lib/rooms/deck/blocks'
import type {Layout} from '../../../../src/lib/rooms/deckData'

/** What the composer needs from the Rooms tool: its calls, its in-page questions, its way to show a room file. */
export type Env = {
  api: <T = any>(path: string, init?: RequestInit & {json?: unknown}) => Promise<T>
  sure: (title: string, ok?: string) => Promise<boolean>
  ask: (title: string, initial?: string) => Promise<string | null>
  blob: (path: string) => Promise<string>
  /** the pictures served by number have changed hands (a reorder gives the numbers out again): fetch them afresh */
  forgetPictures?: () => void
  onFail: (e: unknown) => void
}

export type Item = {id: number; phase_id: number; kind: string; number: number; caption: string | null; url?: string | null; update_id: number | null; deleted?: number; originalSaved?: boolean}
export type NoteRow = {id: number; kind: string; body: string; phase_id: number | null; update_id: number | null; is_question?: number; status: string; supersededBy: number | null; answer?: 'yes' | 'no' | null; answered_by_person_id?: number | null}
export type Full = {room: Record<string, any>; people?: {id: number; name: string; revoked: number}[]; phases: {id: number; name: string; status: string}[]; items: Item[]; notes: NoteRow[]; board?: {number: number; title: string | null; retired?: number}[]}
export type UpdateRow = Record<string, any> & {id: number; number: number; phase_id: number; status: 'draft' | 'published'}
export type Setup = {id: string; name: string; blocks: BlockSpec[]; hand?: Layout['hand']}
