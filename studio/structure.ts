import type {DefaultDocumentNodeResolver, StructureResolver} from 'sanity/structure'

/*
  THE PLAIN FORMS, behind Edit in Pages and Pieces. Structure is not in the top bar (lib/navTools.ts): pages, case studies,
  posts, pieces and the site's settings are changed in their own tabs, and a form is for the few blocks that are drawn but
  not typed in place. Edit opens the document itself; this list is what stands beside it.
*/
export const defaultDocumentNode: DefaultDocumentNodeResolver = (S) => S.document()

const structure: StructureResolver = (S) =>
  S.list()
    .title('Forms')
    .items([
      S.documentTypeListItem('page').title('Pages'),
      S.documentTypeListItem('caseStudy').title('Work and pieces'),
      S.documentTypeListItem('blogPost').title('Posts'),
      S.documentTypeListItem('layout').title('Kept layouts'),
    ])

export default structure
