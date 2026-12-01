import {useEffect, useState} from 'react'
import {useClient} from 'sanity'

/*
  The mark in Studio's top-left corner: Chris's own favicon from Site
  settings (Favicon - the browser-tab icon), so changing it there changes it
  here too. Sanity draws the mark in a small square, which a favicon already
  is. Falls back to the wordmark, then to "RDC" drawn to fit the square, while
  loading or if neither image is set.
*/
const QUERY = `*[_type == "siteSettings" && !(_id in path("versions.**"))][0]{
  "favicon": favicon.asset->url,
  "logo": logo.asset->url
}`

export function StudioLogo() {
  const client = useClient({apiVersion: '2024-01-01'})
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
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
  return (
    <svg viewBox="0 0 40 40" width="100%" height="100%" role="img" aria-label="RDC" style={{display: 'block'}}>
      <text x="20" y="25" textAnchor="middle" textLength="34" lengthAdjust="spacingAndGlyphs" fontSize="16" fontWeight="700" fill="currentColor">
        RDC
      </text>
    </svg>
  )
}
