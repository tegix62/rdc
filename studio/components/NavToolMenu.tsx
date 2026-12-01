import {useEffect, useState} from 'react'
import {useClient, type ToolMenuProps} from 'sanity'
import {arrangeTools} from '../lib/navTools'
import {MISSING_ALT_QUERY} from '../tools/AltTextTool'

/*
  The top bar: four tools, renamed, with the alt-text backlog counted on its
  button so it reads as a to-do (lib/navTools.ts decides the rest).

  Counted on load, and again when the Studio tab becomes visible after being
  in the background - at most once a minute.
*/
export function NavToolMenu(props: ToolMenuProps) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [missing, setMissing] = useState<number | null>(null)

  useEffect(() => {
    let live = true
    let last = 0
    const load = () => {
      // At most once a minute: coming back from Click to edit's preview
      // frame, or switching tabs, would otherwise recount every time, and the
      // count checks every image against every document.
      if (Date.now() - last < 60_000) return
      last = Date.now()
      client
        .fetch<number>(MISSING_ALT_QUERY)
        .then((n) => live && setMissing(n))
        .catch(() => live && setMissing(null))
    }
    const onVisible = () => document.visibilityState === 'visible' && load()
    load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [client])

  return props.renderDefault({...props, tools: arrangeTools(props.tools, missing)})
}
