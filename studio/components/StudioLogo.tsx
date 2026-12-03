import {Component, useEffect, useState, type ReactNode} from 'react'
import {useClient} from 'sanity'

/*
  The mark in Studio's top-left corner: Chris's own favicon from Site
  settings (Favicon - the browser-tab icon), so changing it there changes it
  here too. Sanity draws the mark in a small square, which a favicon already
  is. Falls back to the wordmark, then to "RDC" drawn to fit the square, while
  loading or if neither image is set.

  Sanity also draws this mark on the sign-in screen, before anyone is signed
  in, where the favicon cannot be read: useClient throws there for want of a
  source. That took the sign-in screen down (stage 3 review), so the favicon
  part sits inside a boundary that falls back to the drawn mark.
  scripts/test-studio-logo.mjs holds this.
*/
const QUERY = `*[_type == "siteSettings" && !(_id in path("versions.**"))][0]{
  "favicon": favicon.asset->url,
  "logo": logo.asset->url
}`

/*
  useClient throws where there is no source (the sign-in screen). Whether a
  source exists does not change during one mounted mark - the sign-in screen
  and the signed-in Studio are separate trees - so catching it here keeps the
  hook order stable.
*/
function useClientIfSignedIn() {
  try {
    return useClient({apiVersion: '2024-01-01'})
  } catch {
    return null
  }
}

function FaviconMark() {
  const client = useClientIfSignedIn()
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    if (!client) return
    let live = true
    client
      .fetch<{favicon?: string; logo?: string} | null>(QUERY)
      .then((r) => {
        const url = r?.favicon || r?.logo
        if (live && url) setSrc(`${url}?w=96&h=96&fit=max&auto=format`)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [client])

  if (src) {
    return <img src={src} alt="Rumeau Design Co" style={{display: 'block', width: '100%', height: '100%', objectFit: 'contain'}} />
  }
  return <DrawnMark />
}

function DrawnMark() {
  return (
    <svg viewBox="0 0 40 40" width="100%" height="100%" role="img" aria-label="RDC" style={{display: 'block'}}>
      <text x="20" y="25" textAnchor="middle" textLength="34" lengthAdjust="spacingAndGlyphs" fontSize="16" fontWeight="700" fill="currentColor">
        RDC
      </text>
    </svg>
  )
}

class Boundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false}
  static getDerivedStateFromError() {
    return {failed: true}
  }
  render() {
    return this.state.failed ? <DrawnMark /> : this.props.children
  }
}

export function StudioLogo() {
  return (
    <Boundary>
      <FaviconMark />
    </Boundary>
  )
}
