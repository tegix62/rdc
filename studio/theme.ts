import {buildLegacyTheme} from 'sanity'

/*
  STUDIO'S COLOURS (Studio stage 1): Chris's navy, the site's --color-navy,
  as the accent - buttons, selected items, Publish. Not the focus ring: navy
  all but disappears on the dark theme, so focus keeps Sanity's own blue. Everything else
  stays Sanity's own neutrals, so light and dark both stay legible.
*/
const NAVY = '#002885'

export const theme = buildLegacyTheme({
  '--brand-primary': NAVY,
  '--default-button-primary-color': NAVY,
  '--state-info-color': NAVY,
})
