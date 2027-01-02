/* The bits of 'sanity' the Rooms tool uses, for the demo. useClient answers the pitch picker with sample projects, and the picture chooser with their pictures. */
import {PROJECTS} from './backend'
const PICTURES = PROJECTS.map((p, i) => ({_id: `image-demo${i}-800x600-png`, originalFilename: `picture-${i + 1}.png`, names: [p.title]}))
const picture = (n: number) => ({_type: 'mediaImage', asset: {_ref: `image-case${n}-800x600-png`}})
const STUDIES = [
  {_id: 'case-a', title: 'Two Point Oh', summary: [{children: [{text: 'A year with a band: merch, posters and video.'}]}], main: 'image-case0-800x600-png',
    sections: [{_type: 'mediaRowSection', items: [1, 2, 3, 4, 5, 6, 7, 8].map(picture).concat({_type: 'mediaVideo', asset: {_ref: 'image-poster-800x600-png'}})}]},
  {_id: 'case-b', title: 'Chateau Seven', locked: true, main: 'image-case9-800x600-png'},
]
const client = {
  config: () => ({projectId: 'demo', dataset: 'demo'}),
  fetch: async (query = '') => (query.includes('accessPassword') ? STUDIES : query.includes('sanity.imageAsset') ? PICTURES : PROJECTS.map(({_id, title}) => ({_id, title}))),
}
export const useClient = () => client
export type LayoutProps = any
