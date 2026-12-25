/*
  THE SITE'S OWN STYLES, inside the tool: what is drawn in a SiteDraw is drawn by the stylesheets the site is built with,
  nested under it so nothing of them reaches the Studio. So the header, the footer, the contact form and a result look
  as they do there, and follow when the site's styles change. Nesting reaches its media queries too: at this window's
  width, the site's rules for that width.
*/
import {useLayoutEffect} from 'react'
import type {HTMLAttributes} from 'react'
import base from '../../../src/styles/parts/01-base.css?raw'
import chrome from '../../../src/styles/parts/02-site-chrome.css?raw'
import about from '../../../src/styles/parts/04-about.css?raw'
import caseStudy from '../../../src/styles/parts/06-case-study.css?raw'
import media from '../../../src/styles/parts/08-media.css?raw'
import contact from '../../../src/styles/parts/09-contact.css?raw'
import upClose from '../../../src/styles/parts/14-up-close.css?raw'
import plain from '../../../src/styles/parts/16-plain.css?raw'
import {PLAIN} from '../../../src/lib/plain'

const site = [base, chrome, about, caseStudy, media, contact, upClose, plain].join('\n')
  .replace(/:root\[data-plain\]/g, '&[data-plain]')
  .replace(/:root\s*\{/g, '& {')

/* what the site has as fields and controls is drawn here as boxes that look like them */
const DRAWN = `
& { font-family: var(--font-body); font-size: 16px; line-height: var(--lh-prose); color: var(--color-ink); overflow-wrap: break-word; text-align: left; }
p { margin: 1em 0; }
fieldset { margin: 0 2px; padding: 0.35em 0.75em 0.625em; border: 2px groove #c0c0c0; min-width: 0; }
legend { padding: 0 2px; }
/* a button's line is the browser's own, not the page's: 44px tall on the site */
.contact-form__nav > .button { line-height: normal; }
[data-form-box] { display: block; min-height: 2.875rem; padding: 0.625rem 1rem; border: 1px solid var(--color-border); border-radius: 0.25rem; color: var(--color-gray); }
[data-form-box][data-area] { min-height: 5.375rem; padding-top: 0.75rem; }
[data-form-thumb] { position: absolute; top: 50%; width: 1.25rem; height: 1.25rem; transform: translateY(-50%); border-radius: 50%; background: var(--color-navy); border: 2px solid var(--color-white); box-shadow: 0 0 0 1px var(--color-navy); }
[data-form-tick] { flex: none; width: 13px; height: 13px; border: 1px solid #767676; border-radius: 2px; }
`
const CSS = `[data-site-draw] {\n${site}\n${DRAWN}\n}`

export function SiteDraw({children, ...rest}: HTMLAttributes<HTMLDivElement> & {[k: `data-${string}`]: string | undefined}) {
  useLayoutEffect(() => {
    if (document.querySelector('style[data-site-draw-css]')) return
    const el = document.createElement('style')
    el.setAttribute('data-site-draw-css', '')
    el.textContent = CSS
    document.head.appendChild(el)
  }, [])
  return <div data-site-draw data-plain={PLAIN ? '' : undefined} {...rest}>{children}</div>
}
