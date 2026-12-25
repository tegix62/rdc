/*
  A page not saved yet: what a plus in the list opens. It is held by usePageDoc until something is typed or added;
  the first write creates the draft. It carries what Studio's own "new" would have set and the site reads.
*/
import {LexoRank} from 'lexorank'
import {addressFree} from '../../../src/lib/pageAddresses'
import {CONTACT_PAGE} from '../../../src/lib/builder/fixedPage'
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

export type Problem = 'title' | 'address' | null

/* What stops Publish (a sketch needs only its title): no title, no address, or an address another document of this kind (or the site itself) holds. */
export async function publishProblem(client: any, doc: any): Promise<Problem> {
  if (!String(doc?.title ?? '').trim()) return 'title'
  /* a sketch is never on the site, so it has no address to need */
  if (doc._type === 'caseStudy' && doc.pageType !== 'Case Study' && doc.category === 'Sketch') return null
  const slug = doc.slug?.current
  if (!slug) return 'address'
  const id = String(doc._id).replace(/^drafts\./, '')
  const found = await client.fetch(
    `{"other": count(*[_type == $type && slug.current == $slug && !(_id in [$id, $draft]) && !(_id in path("versions.**"))]), "live": *[_id == $id][0].slug.current}`,
    {type: doc._type, slug, id, draft: `drafts.${id}`},
  )
  /* a page with a file of its own (About, Video) keeps the address it is published at; Contact's is kept for it before it is */
  const own = id === CONTACT_PAGE._id && slug === 'contact'
  return found?.other || (!own && doc._type === 'page' && slug !== found?.live && !addressFree(slug)) ? 'address' : null
}
