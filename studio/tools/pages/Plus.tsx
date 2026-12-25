/* PAGES: the plus on the strips and the empty places. Drawn, not typed: two bars, navy unless the page's colour needs white, 2px, square ends, 16px across. */
import {NAVY} from '../look'

export function Plus({color = NAVY}: {color?: string}) {
  return (
    <span aria-hidden="true" data-plus style={{position: 'relative', display: 'block', width: 16, height: 16, flex: 'none'}}>
      <span style={{position: 'absolute', left: 0, top: 7, width: 16, height: 2, background: color}} />
      <span style={{position: 'absolute', left: 7, top: 0, width: 2, height: 16, background: color}} />
    </span>
  )
}
