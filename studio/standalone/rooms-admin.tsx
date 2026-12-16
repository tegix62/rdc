/*
  ROOMS, AS A PAGE OF ITS OWN: https://rumeaudesign.co/rooms-admin/

  The same Rooms tool the Studio shows, mounted here so it runs on the same
  site as its backend (/api/rooms-admin). Safari and every iPhone browser
  refuse to send the Cloudflare Access cookie from rumeau-design-co.sanity.studio
  to rumeaudesign.co (a cross-site request), so inside the Studio, Rooms can
  never tell it is signed in on a phone: an endless login. From here the
  cookie is the site's own and just works.

  The page holds nothing private: every call goes to /api/rooms-admin, which
  Access locks. Built into public/rooms-admin/ by scripts/build-rooms-admin.mjs.
*/
import {createRoot} from 'react-dom/client'
import {ThemeProvider, LayerProvider, Card} from '@sanity/ui'
import {buildTheme} from '@sanity/ui/theme'
import {roomsTool} from '../tools/RoomsTool'
import {StudioLook} from '../components/StudioLook'

/*
  Two switches for finding out why a phone paints this page wrong, which can't be
  reproduced off the phone: add them to the address.
    ?plain    nothing sticks: the bars scroll with the page
    ?outline  every box gets a red outline, so a box that is there but unpainted shows
    ?hide=X   hides what the CSS selector X matches (?hide=textarea, ?hide=select, ?hide=input): finds which control breaks painting
    ?flat     text boxes drawn without positioning or stacking tricks
*/
const flags = new URLSearchParams(window.location.search)
const debugCss = [
  flags.has('plain') && '[data-back-bar], [data-pane-tabs], [data-send] { position: static !important; }',
  flags.get('hide') && `[data-rooms-root] ${flags.get('hide')!.replace(/[{}<>;]/g, '')} { display: none !important; }`,
  flags.has('flat') && '[data-rooms-root] textarea { position: static !important; z-index: auto !important; }',
  flags.has('outline') && '[data-rooms-root] * { outline: 1px solid rgba(255,0,0,.45) !important; }',
].filter(Boolean).join('\n')
if (debugCss) document.head.appendChild(Object.assign(document.createElement('style'), {textContent: debugCss}))

const Tool = roomsTool.component as any
const theme = buildTheme()

createRoot(document.getElementById('root')!).render(
  <ThemeProvider theme={theme}>
    <LayerProvider>
      <Card style={{minHeight: '100%'}}>
        <StudioLook {...({renderDefault: () => <Tool />} as any)} />
      </Card>
    </LayerProvider>
  </ThemeProvider>,
)
