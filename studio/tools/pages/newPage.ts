/*
  A page not saved yet: what a plus in the list opens. It is held by usePageDoc until something is typed or added;
  the first write creates the draft. It carries what Studio's own "new" would have set and the site reads.
*/
import {LexoRank} from 'lexorank'
import type {PageDoc} from './usePageDoc'

export type NewType = 'caseStudy' | 'page' | 'blogPost'

export async function newPage(client: any, type: NewType): Promise<PageDoc> {
  const base = {_id: crypto.randomUUID(), _type: type}
  if (type === 'page') return {...base, sections: []}
  if (type === 'blogPost') return {...base, body: [], publishedAt: new Date().toISOString(), author: 'Chris Rumeau'}
  /* last in Work: the rank @sanity/orderable-document-list gives a new document */
  const last = await Promise.resolve(client.fetch(`*[_type == "caseStudy" && defined(orderRank)] | order(orderRank desc)[0].orderRank`)).catch(() => null)
  let rank = LexoRank.min()
  try { if (last) rank = LexoRank.parse(last) } catch { /* a rank this cannot read: start from the bottom */ }
  return {...base, pageType: 'Case Study', sections: [], orderRank: rank.genNext().genNext().toString()}
}
