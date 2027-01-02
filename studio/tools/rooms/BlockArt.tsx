/*
  ROOMS: each kind of block as a small drawing of itself, for the grid behind "Add a block" (../AddGrid.tsx, the same
  one Pages uses).
*/
import type {ReactNode} from 'react'
import type {BlockType} from '../../../src/lib/rooms/deck/blocks'
import {r, type AddItem} from '../AddGrid'
import {COLOR, NAVY} from '../look'
import {BLOCK_NAME, type offers} from './blocksUi'
import {COPY} from './ui/copy'

const line = (d: string, w = 1) => <path key={d} d={d} fill="none" stroke={NAVY} strokeWidth={w} />

const ART: Record<BlockType, ReactNode> = {
  cover: [r(0, 0, 64, 44), r(8, 28, 34, 6, true)],
  words: [r(2, 8, 60, 7, true), r(2, 20, 52, 7, true), r(2, 32, 34, 3, true)],
  note: [r(8, 0, 48, 44), r(14, 8, 24, 4, true), line('M14 18.5H50M14 25.5H50M14 32.5H38')],
  video: [r(0, 0, 64, 44), <path key="play" d="M26 12l16 10-16 10z" fill={NAVY} />],
  set: [r(0, 0, 20, 21), r(22, 0, 20, 21), r(44, 0, 20, 21), r(0, 23, 20, 21), r(22, 23, 20, 21), r(44, 23, 20, 21)],
  board: [r(0, 0, 26, 30), r(28, 0, 18, 16), r(48, 0, 16, 24), r(28, 18, 18, 26), r(0, 32, 26, 12), r(48, 26, 16, 18)],
  quote: [line('M5 17V9h8v8l-5 7M19 17V9h8v8l-5 7', 2), line('M6 33.5H58M6 40.5H40')],
  media: [r(0, 0, 64, 44), line('M1 34l18-16 16 14 10-9 18 14')],
  questions: [line('M2 8.5H46M2 30.5H46'), r(2, 13, 60, 8), r(2, 35, 60, 8)],
  asked: [r(2, 4, 8, 8), r(2, 18, 8, 8), r(2, 32, 8, 8), line('M16 8.5H62M16 22.5H62M16 36.5H46')],
  agreed: [line('M2 8l3 3 6-6M2 22l3 3 6-6M2 36l3 3 6-6', 2), line('M18 8.5H62M18 22.5H62M18 36.5H48')],
  progress: [line('M6 22.5H58'), r(2, 18, 9, 9, true), r(27, 18, 9, 9, true), r(53, 18, 9, 9), line('M2 34.5H14M26 34.5H40M50 34.5H62')],
  next: [r(2, 8, 30, 4, true), line('M2 20.5H30M2 27.5H30M2 34.5H20'), line('M36 22H60M51 13l9 9-9 9', 2)],
  files: [line('M14 2h24l12 12v28H14zM38 2v12h12'), line('M32 19v15M25 27l7 7 7-7', 2)],
  ask: [line('M32 5l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z'), line('M2 41.5H14M50 41.5H62')],
  newpage: [<rect key="dash" x="12" y="1" width="40" height="42" fill={COLOR.white} stroke={NAVY} strokeWidth="2" strokeDasharray="5 3" />, line('M32 13v18M23 22h18', 2)],
}

const item = (t: BlockType): AddItem => ({id: t, label: BLOCK_NAME[t], art: ART[t]})
/** What a plus offers, in its two groups (blocksUi.ts). */
/** `study`: a deck can also take a whole case study, which comes in as a Text and a Media (CaseStudy.tsx). */
export const addItems = ({first, project}: ReturnType<typeof offers>, study = false): AddItem[] => [...(study ? [{id: 'case', label: COPY.caseStudy.title, art: ART.media}] : []), ...first.map(item), ...project.map((t, i) => ({...item(t), ...(i ? {} : {group: COPY.elements.project})}))]

/* What an area drawn on the page offers (ElementChooser.tsx): the same drawings, by the names it uses. */
export const elementArt = {text: ART.note, image: ART.media, sketches: ART.set}
