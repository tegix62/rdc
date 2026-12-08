/* The bits of 'sanity' the Rooms tool uses, for the demo. useClient answers the pitch picker with sample projects. */
import {PROJECTS} from './backend'
export const useClient = () => ({fetch: async () => PROJECTS.map(({_id, title}) => ({_id, title}))})
export type LayoutProps = any
