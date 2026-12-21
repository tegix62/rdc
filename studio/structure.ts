import type {DefaultDocumentNodeResolver, StructureBuilder, StructureResolver} from 'sanity/structure'
import type {ConfigContext} from 'sanity'
import {orderableDocumentListDeskItem} from '@sanity/orderable-document-list'
import {FontsPane} from './tools/FontsTool'
import {PiecesPane} from './components/pieces/PiecesPane'
import {PostLayoutView} from './components/PostLayoutView'
import {map} from 'rxjs'

/*
  THE SIDE LIST, grouped by what Chris comes in to do (Studio stage 1, see
  docs/superpowers/specs/2026-12-01-studio-overhaul-design.md):

    Work       each project by name, Pieces, Sketches   - most visits
    Writing    each page by name, Blog                  - now and then
    Site       Settings, Contact form, Fonts

  Flat on purpose (Chris: "everything is one or two columns deeper than it
  needs to be"). Projects and pages are few, so they sit in this list
  themselves and open straight to their form: two columns, not three. The
  list follows the dataset live. Reordering projects keeps its own list
  ("Reorder projects"); new projects and pages come from this list's menu.

  Tags are not listed. Nothing on the site reads them and no field points at
  them; the type stays in the schema, so nothing stored is lost.

  A page, a project and a blog post open on their Layout view (the page placed on its layout, as it looks on the
  site; components/PostLayoutView.tsx): the way a page opens (Chris, 20 Dec). The Page tab beside it is the form,
  which keeps the title, slug, SEO and the block list. Every other document opens on its form. The Preview view that
  used to sit beside it went in stage 1: "Click to edit" in the top bar shows the same preview site.
*/
export const defaultDocumentNode: DefaultDocumentNodeResolver = (S, {schemaType}) =>
  schemaType === 'blogPost' || schemaType === 'caseStudy' || schemaType === 'page'
    ? S.document().views([S.view.component(PostLayoutView).id('layout').title('Layout'), S.view.form().title('Page')])
    : S.document()

/*
  A one-of-a-kind document (Site settings, the contact form), opened
  directly rather than as a list of one. Its id is looked up when it opens,
  because these were created by hand and do not have fixed ids. Copies held
  in a Release (versions.*) are skipped. A draft-only
  document still opens (the drafts. prefix is dropped: Studio wants the
  published id and shows the draft over it); with none at all, the plain
  list appears so one can be created.
*/
function singleton(S: StructureBuilder, context: ConfigContext, type: string, title: string) {
  return S.listItem()
    .id(type)
    .title(title)
    .schemaType(type)
    .child(async () => {
      const id = await context
        .getClient({apiVersion: '2024-01-01'})
        .fetch<string | null>('*[_type == $type && !(_id in path("versions.**"))][0]._id', {type})
      if (!id) return S.documentTypeList(type).title(title)
      return S.document()
        .schemaType(type)
        .documentId(id.replace(/^drafts\./, ''))
        .title(title)
    })
}

type Row = {_id: string; title?: string}

/* Published and draft copies are one row; a draft-only document still shows. */
function dedupe(rows: Row[]): Row[] {
  const seen = new Map<string, Row>()
  for (const r of rows) {
    const id = r._id.replace(/^drafts\./, '')
    if (!seen.has(id) || !r._id.startsWith('drafts.')) seen.set(id, {...r, _id: id})
  }
  return [...seen.values()]
}

const ROOT_QUERY = `{
  "projects": *[_type == "caseStudy" && pageType == "Case Study" && !(_id in path("versions.**"))] | order(orderRank asc) {_id, title},
  "pages": *[_type == "page" && !(_id in path("versions.**"))] | order(title asc) {_id, title}
}`

function docItem(S: StructureBuilder, type: string, row: Row) {
  return S.listItem()
    .id(`${type}-${row._id}`.replace(/[^a-zA-Z0-9_-]/g, '_'))
    .title(row.title || 'Untitled')
    .schemaType(type)
    .child(S.document().schemaType(type).documentId(row._id))
}

const structure: StructureResolver = (S, context) =>
  context.documentStore.listenQuery(ROOT_QUERY, {}, {apiVersion: '2024-01-01'}).pipe(
    map((res: {projects?: Row[]; pages?: Row[]}) =>
      S.list()
        .title('Content')
        .menuItems([
          S.menuItem().title('New project').intent({type: 'create', params: {type: 'caseStudy', template: 'caseStudy-project'}}),
          S.menuItem().title('New page').intent({type: 'create', params: {type: 'page'}}),
        ])
        .items([
          S.divider().title('Work'),
          ...dedupe(res?.projects || []).map((r) => docItem(S, 'caseStudy', r)),
          /*
            Drag to order: the order here is the order the site shows the
            case studies in (the hidden orderRank field - see caseStudy.ts).
            The rows above follow the same order.
          */
          orderableDocumentListDeskItem({
            type: 'caseStudy',
            title: 'Reorder projects',
            id: 'projects-ordered',
            filter: 'pageType == "Case Study"',
            S,
            context,
          }),
          /*
            "Pieces": the single works that fill the portfolio grid (Grid
            Items), as a wall of thumbnails with filters, search and a List
            view (components/pieces/, Studio stage 3).
          */
          S.listItem()
            .id('pieces')
            .title('Pieces')
            .schemaType('caseStudy')
            .child(
              S.component(PiecesPane)
                .id('pieces-gallery')
                .title('Pieces')
                /* Claims opening a piece so it opens beside the gallery (stage 3 review). */
                .canHandleIntent((intent: string, params: any) => (intent === 'edit' || intent === 'create') && params?.type === 'caseStudy' && params?.template !== 'caseStudy-project')
                .child((id: string) => S.document().documentId(id).schemaType('caseStudy')),
            ),
          /* The sketches, kept off the site for now (Category field in caseStudy.ts). */
          S.listItem()
            .id('sketches')
            .title('Sketches')
            .schemaType('caseStudy')
            .child(
              S.documentList()
                .title('Sketches')
                .schemaType('caseStudy')
                .filter('_type == "caseStudy" && category == "Sketch"')
                .defaultOrdering([{field: 'title', direction: 'asc'}])
                .initialValueTemplates([S.initialValueTemplateItem('caseStudy-sketch')]),
            ),

          S.divider().title('Writing'),
          ...dedupe(res?.pages || []).map((r) => docItem(S, 'page', r)),
          S.documentTypeListItem('blogPost').title('Blog'),

          S.divider().title('Site'),
          singleton(S, context, 'siteSettings', 'Settings'),
          singleton(S, context, 'contactForm', 'Contact form'),
          S.documentTypeListItem('layout').title('Kept layouts'),
          S.documentTypeListItem('latticeDef').title('Lattices'),
          S.listItem().id('fonts').title('Fonts').child(S.component(FontsPane).id('fonts-pane').title('Fonts')),
        ]),
    ),
  )

export default structure
