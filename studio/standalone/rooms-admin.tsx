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
