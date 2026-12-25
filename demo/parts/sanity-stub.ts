/* `sanity` for the parts page: nothing is read or written. Page settings asks for the project's name, to draw a picture. */
export const useClient = () => ({fetch: async () => [], config: () => ({projectId: 'none', dataset: 'none'})})
export type LayoutProps = any
