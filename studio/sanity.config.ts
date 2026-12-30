import {defineConfig} from 'sanity'
/* The site's two faces, so the Layout view and the Layouts tool set text as the page does (src/layouts/Layout.astro) */
import '@fontsource-variable/inter-tight'
import '@fontsource/gothic-a1/400.css'
import '@fontsource/gothic-a1/500.css'
import '@fontsource/gothic-a1/700.css'
import {structureTool} from 'sanity/structure'
import {schemaTypes} from './schemaTypes'
import structure, {defaultDocumentNode} from './structure'
import {openLiveAction, passwordBadge} from './documentActions'
import {piecesTool} from './tools/PiecesTool'
import {pagesTool} from './tools/PagesTool'
import {roomsTool} from './tools/RoomsTool'
import {siteTool} from './tools/SiteTool'
import {newDocumentChoices} from './lib/navTools'
import {NavToolMenu} from './components/NavToolMenu'
import {StudioLook} from './components/StudioLook'
import {StudioLogo} from './components/StudioLogo'
import {theme} from './theme'

export default defineConfig({
  name: 'default',
  title: 'Rumeau Design Co',
  // Navy accent, square corners, 1px selection (theme.ts, components/StudioLook.tsx).
  theme,
  icon: StudioLogo,
  // Keeps your sign-in as a token the Studio can read, not a cookie, so the video upload can send it (S7).
  auth: {loginMethod: 'token'},

  projectId: '8337vjtf',
  dataset: 'production',

  plugins: [
    structureTool({structure, defaultDocumentNode}),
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

      These templates make the thing that is asked for, from Studio's own Create
      menu and Structure's.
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
    newDocumentOptions: newDocumentChoices,
    actions: (prev) => [...prev, openLiveAction],
    badges: (prev) => [...prev, passwordBadge],
  },

  /*
    Pages first: Studio opens on the first tool here, whatever order the bar draws them in. Sanity's own Structure
    follows: it opens the plain form behind Edit, and is not in the bar.
  */
  tools: (prev) => [pagesTool, piecesTool, roomsTool, siteTool, ...prev],

  // Order and names: lib/navTools.ts.
  studio: {components: {toolMenu: NavToolMenu, layout: StudioLook}},
})
