/* The bits of 'sanity' the Rooms tool uses, for the demo. useClient answers the pitch picker with sample projects, and the picture chooser with their pictures. */
import {PROJECTS} from './backend'
const PICTURES = PROJECTS.map((p, i) => ({_id: `image-demo${i}-800x600-png`, originalFilename: `picture-${i + 1}.png`, names: [p.title]}))
const client = {
  config: () => ({projectId: 'demo', dataset: 'demo'}),
  fetch: async (query = '') => (query.includes('sanity.imageAsset') ? PICTURES : PROJECTS.map(({_id, title}) => ({_id, title}))),
}
export const useClient = () => client
export type LayoutProps = any
