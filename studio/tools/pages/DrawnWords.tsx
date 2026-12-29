/*
  PAGES: words as they look when they are not being typed in. The one piece that draws paragraphs, headings, lists and
  quotes for a page's text, a post and a case study's top; each says its own sizes (`look`, or `gap` for the plain ones).
  Typed words are TypeWords.tsx.
*/
import type {CSSProperties, ReactNode} from 'react'
import {runsOf, styleAttrs} from '../../../src/lib/builder/words'
import type {Run} from '../../../src/lib/builder/words'

/** A paragraph's words with their marks. */
export const drawnRuns = (runs: Run[]): ReactNode => runs.map((r, i) => {
  if (!r.marks.length) return r.text
  const has = (m: string) => r.marks.includes(m), link = r.marks.some((m) => !['strong', 'em', 'underline', 'strike-through', 'code'].includes(m))
  const lines = [(link || has('underline')) && 'underline', has('strike-through') && 'line-through'].filter(Boolean).join(' ')
  return <span key={i} style={{fontWeight: has('strong') ? 700 : undefined, fontStyle: has('em') ? 'italic' : undefined, textDecoration: lines || undefined, fontFamily: has('code') ? 'monospace' : undefined}}>{r.text}</span>
})

/** Lists, quotes and headings under `at`, where the words are drawn or typed: as the site draws them. A heading's size is the place's own. */
export const wordsCss = (at: string): string => `
${at} [data-para][data-list]{display:list-item;margin-left:40px!important;list-style:disc outside}
${at} [data-para][data-list=number]{list-style-type:decimal}
${at} :not([data-list=number])+[data-list=number],${at} [data-list=number]:first-child{counter-set:list-item 1}
${at} [data-list=""]+[data-list=""],${at} [data-list=number]+[data-list=number]{margin-top:0!important}
${at} [data-para][data-q]{border-left:3px solid;padding-left:24px;font-style:italic}
${at} [data-para][data-h]{font-family:"Inter Tight Variable","Inter Tight",sans-serif;font-weight:700}`

interface Props {
  body: any[]
  /** the attribute that names a paragraph: `data-para`, or a post's `data-key` */
  keyed?: 'para' | 'key'
  /** the space between paragraphs, px, for words that stand one under another */
  gap?: number
  /** a place with sizes of its own says each paragraph's */
  look?: (block: any, i: number) => CSSProperties
  /** more attributes for every paragraph */
  attrs?: Record<string, string | boolean>
  /** what stands in a paragraph with no words */
  empty?: (block: any, i: number) => ReactNode
}
export function DrawnWords({body, keyed = 'para', gap = 0, look, attrs, empty}: Props) {
  return <>{body.map((b, i) => {
    const runs = runsOf(b), key = String(b?._key ?? i)
    return (
      <p key={key} {...{[`data-${keyed}`]: key}} {...attrs} {...styleAttrs(b)} style={look ? look(b, i) : {margin: 0, marginTop: i ? gap : 0, minHeight: 24, whiteSpace: 'pre-wrap'}}>
        {!empty || runs.some((r) => r.text.trim()) ? drawnRuns(runs) : empty(b, i)}
      </p>
    )
  })}</>
}
