/*
  The site's Sanity client as the site's drawing code gets it inside the Studio (studio/astro.mjs swaps it in for
  src/lib/sanity.ts): the same addresses for pictures, and the Studio's own login for the queries. Published content,
  as a visitor gets it; the page being edited is handed to the drawing as it is.
*/
import {createClient} from '@sanity/client'

let studio: any = null
export const setSiteClient = (client: any) => { studio = client.withConfig?.({perspective: 'published'}) ?? client }

export const sanityClient = Object.assign(createClient({projectId: '8337vjtf', dataset: 'production', apiVersion: '2024-01-01', useCdn: false}), {
  /* a list that cannot be read (no connection) is drawn empty; the rest of the page still shows */
  fetch: (query: string, params?: Record<string, unknown>) => studio.fetch(query, params ?? {}).catch((e: unknown) => { console.warn('[pages] the site\'s query failed', e); return [] }),
})
