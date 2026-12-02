import type {DefaultDocumentNodeResolver, StructureBuilder, StructureResolver} from 'sanity/structure'
import type {ConfigContext} from 'sanity'
import {orderableDocumentListDeskItem} from '@sanity/orderable-document-list'
import {FontsPane} from './tools/FontsTool'
import {PiecesPane} from './components/pieces/PiecesPane'

/*
  THE SIDE LIST, grouped by what Chris comes in to do (Studio stage 1, see
  docs/superpowers/specs/2026-12-01-studio-overhaul-design.md):

    Work       Projects, Pieces, Sketches   - most visits
    Writing    Pages, Blog                  - now and then
    Site settings: the settings themselves, the contact form, fonts

  Tags are not listed. Nothing on the site reads them and no field points at
  them; the type stays in the schema, so nothing stored is lost.

  Every document opens on its form alone. The Preview view that used to sit
  beside it went in stage 1: "Click to edit" in the top bar shows the same
  preview site.
*/
export const defaultDocumentNode: DefaultDocumentNodeResolver = (S) => S.document()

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

const structure: StructureResolver = (S, context) =>
  S.list()
    .title('Content')
    .items([
      S.divider().title('Work'),
      /*
        Drag to order: the order here is the order the site shows the case
        studies in (the hidden orderRank field - see caseStudy.ts). Chris:
        "make the case studies draggable so that I could order them
        according to the way that I want them to be seen".
      */
      orderableDocumentListDeskItem({
        type: 'caseStudy',
        title: 'Projects',
        id: 'projects-ordered',
        filter: 'pageType == "Case Study"',
        S,
        context,
      }),
      /*
        "Pieces": the single works that fill the portfolio grid (Grid Items),
        as a wall of thumbnails with filters, search and a List view
        (components/pieces/, Studio stage 3). A tile opens its piece beside.
      */
      S.listItem()
        .id('pieces')
        .title('Pieces')
        .schemaType('caseStudy')
        .child(
          S.component(PiecesPane)
            .id('pieces-gallery')
            .title('Pieces')
            /*
              Claims opening a piece (a new one from the gallery, or "Grid
              Item" from Create) so it opens beside the gallery. Without this
              the Projects list claimed every caseStudy, and a new piece
              opened under Projects (stage 3 review).
            */
            .canHandleIntent((intent: string, params: any) => (intent === 'edit' || intent === 'create') && params?.type === 'caseStudy' && params?.template !== 'caseStudy-project')
            .child((id: string) => S.document().documentId(id).schemaType('caseStudy')),
        ),
      /*
        The sketches, on their own: kept off the site for now (see the
        Category field in caseStudy.ts). New ones are filed as sketches
        already - drop the picture in, give it a title, and pick what it is
        a sketch of under Belongs to.
      */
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
      S.documentTypeListItem('page').title('Pages'),
      S.documentTypeListItem('blogPost').title('Blog'),

      S.divider(),
      S.listItem()
        .id('site-settings')
        .title('Site settings')
        .schemaType('siteSettings')
        .child(
          S.list()
            .title('Site settings')
            .items([
              singleton(S, context, 'siteSettings', 'Settings'),
              singleton(S, context, 'contactForm', 'Contact form'),
              S.listItem().id('fonts').title('Fonts').child(S.component(FontsPane).id('fonts-pane').title('Fonts')),
            ]),
        ),
    ])

export default structure
