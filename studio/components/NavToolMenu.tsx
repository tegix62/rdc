import {useEffect, useState} from 'react'
import {useClient, type ToolMenuProps} from 'sanity'
import {arrangeTools} from '../lib/navTools'
import {MISSING_ALT_QUERY} from '../tools/AltTextTool'

/*
  The top bar: four tools, renamed, with the alt-text backlog counted on its
  button so it reads as a to-do (lib/navTools.ts decides the rest).

  Counted once on load and again whenever the window regains focus, which is
  when Chris comes back from writing alt text in the tool itself.
*/
export function NavToolMenu(props: ToolMenuProps) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [missing, setMissing] = useState<number | null>(null)

  useEffect(() => {
    let live = true
    const load = () =>
      client
        .fetch<number>(MISSING_ALT_QUERY)
        .then((n) => live && setMissing(n))
        .catch(() => live && setMissing(null))
    load()
    window.addEventListener('focus', load)
    return () => {
      live = false
      window.removeEventListener('focus', load)
    }
  }, [client])

  return props.renderDefault({...props, tools: arrangeTools(props.tools, missing)})
}
