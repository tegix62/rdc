import {defineConfig} from 'sanity'
/* The site's two faces, so the Layout view and the Layouts tool set text as the page does (src/layouts/Layout.astro) */
import '@fontsource-variable/inter-tight'
import '@fontsource/gothic-a1/400.css'
import '@fontsource/gothic-a1/500.css'
import '@fontsource/gothic-a1/700.css'
import {structureTool} from 'sanity/structure'
import {defineLocations, presentationTool} from 'sanity/presentation'
import {schemaTypes} from './schemaTypes'
import structure, {defaultDocumentNode} from './structure'
import {openLiveAction, passwordBadge} from './documentActions'
import {altTextTool} from './tools/AltTextTool'
import {bulkSketchTool} from './tools/BulkSketchTool'
import {layoutsTool} from './tools/LayoutsTool'
import {pagesTool} from './tools/PagesTool'
import {roomsTool} from './tools/RoomsTool'
import {NavToolMenu} from './components/NavToolMenu'
import {StudioLook} from './components/StudioLook'
import {StudioLogo} from './components/StudioLogo'
import {theme} from './theme'

// Which site the Presentation tab loads in its preview panel.
//
// Defaults to the deployed preview, so the Studio works from any device with
// nothing running locally. Click-to-edit works there, but the page only
// reflects changes after a rebuild, since that site is statically generated.
//
// For live-as-you-type editing, run the site locally with `npm run dev` and
// set SANITY_STUDIO_PREVIEW_URL=http://localhost:4321 - a dev server renders
// each request on demand, so edits appear immediately.
//
// Whichever URL is used, that site must be built with
// PUBLIC_SANITY_VISUAL_EDITING=true or there will be nothing to click.
const PREVIEW_URL =
  process.env.SANITY_STUDIO_PREVIEW_URL || 'https://preview.rumeau-design-co.pages.dev'


export default defineConfig({
  name: 'default',
  title: 'Rumeau Design Co',
  // Navy accent, square corners, 1px selection (theme.ts, components/StudioLook.tsx).
  theme,
  icon: StudioLogo,

  projectId: '8337vjtf',
  dataset: 'production',

  plugins: [
    structureTool({structure, defaultDocumentNode}),
    presentationTool({
      // "Click to edit" in the top bar (lib/navTools.ts renames it there too).
      title: 'Click to edit',
      previewUrl: {
        initial: PREVIEW_URL,
      },
      // Without this, Presentation loads the page but refuses to talk to it,
      // reporting "unable to connect" with the Edit toggle greyed out. It
      // defaults to null, which only permits a preview on the Studio's own
      // origin - and the Studio is on sanity.studio while the site is on
      // pages.dev. Deploy-specific URLs get a wildcard so a preview of an
      // older build still connects.
      allowOrigins: [
        'https://preview.rumeau-design-co.pages.dev',
        'https://*.rumeau-design-co.pages.dev',
        'http://localhost:4321',
      ],
      /*
        Where each document lives on the preview, so a post or case study
        shows an "open in preview" link at the top of its form and the
        Presentation pane goes straight to it. The preview build reads
        drafts (src/lib/sanity.ts), so this works for a post that has never
        been published - but only after the preview has rebuilt, and only
        once the post has a slug.
      */
      resolve: {
        locations: {
          blogPost: defineLocations({
            select: {title: 'title', slug: 'slug.current'},
            resolve: (doc) => ({
              locations: doc?.slug ? [{title: doc.title || 'Untitled post', href: `/blog/${doc.slug}`}] : [],
            }),
          }),
          caseStudy: defineLocations({
            select: {title: 'title', slug: 'slug.current', pageType: 'pageType'},
            resolve: (doc) => ({
              locations:
                doc?.slug && doc.pageType === 'Case Study'
                  ? [{title: doc.title || 'Untitled', href: `/work/${doc.slug}`}]
                  : [],
            }),
          }),
        },
      },
    }),
  ],

  schema: {
    types: schemaTypes,
    /*
      WHAT "NEW" MEANS IN EACH LIST.

      pageType decides which two thirds of the form apply, and it defaults to
      'Case Study' - so every one of the 67 grid items was created as a
      project and then changed. That is a step per tile, and a step that is
      easy to forget: a tile left as a Case Study gets a page at /work/… with
      nothing on it.

      These templates let the Structure lists create the thing they list. See
      structure.ts, where each list names the one it uses.
    */
    templates: (prev) => [
      ...prev,
      {
        id: 'caseStudy-project',
        title: 'Project page',
        schemaType: 'caseStudy',
        value: {pageType: 'Case Study'},
      },
      {
        id: 'caseStudy-grid-item',
        title: 'Grid Item',
        schemaType: 'caseStudy',
        value: {pageType: 'Grid Item'},
      },
      // A sketch: a piece, filed as one, so the site keeps it out for now.
      {
        id: 'caseStudy-sketch',
        title: 'Sketch',
        schemaType: 'caseStudy',
        value: {pageType: 'Grid Item', category: 'Sketch'},
      },
    ],
  },

  /*
    Appended to what Sanity already provides rather than replacing it: the
    default actions are publish, unpublish, duplicate, delete and discard
    changes, and every one of them is load-bearing. `prev` first, ours after.

    See documentActions.ts for what each one is for.
  */
  document: {
    actions: (prev) => [...prev, openLiveAction],
    badges: (prev) => [...prev, passwordBadge],
  },

  /*
    A tab of its own for alt text, because it is a backlog rather than an
    edit: 145 images in use with none described, and the media library edits
    one asset at a time. Appended to the default tools - Structure
    and Presentation (shown as "Click to edit") stay where they are.
  */
  tools: (prev) => [...prev, pagesTool, roomsTool, altTextTool, bulkSketchTool, layoutsTool],

  // Order, names and the alt-text count: lib/navTools.ts.
  studio: {components: {toolMenu: NavToolMenu, layout: StudioLook}},
})
