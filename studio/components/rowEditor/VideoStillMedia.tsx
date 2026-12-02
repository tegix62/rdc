import {providerStill} from './media'

/*
  The picture in a video item's own Sanity preview (search, lists, block
  previews): a YouTube or Vimeo still, or the file's first frame. A poster,
  when there is one, is handed to Sanity directly instead (caseStudySections).
*/
export function videoPreviewMedia(url?: string, src?: string) {
  const still = providerStill(url)
  if (still) return () => <img src={still} alt="" style={{width: '100%', height: '100%', objectFit: 'cover'}} />
  if (src) return () => <video src={`${src}#t=0.1`} muted playsInline preload="metadata" style={{width: '100%', height: '100%', objectFit: 'cover'}} />
  return undefined
}
