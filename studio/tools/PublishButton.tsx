/*
  Publish, for Pages, Pieces and Site: the document's own publish operation (what Structure's Publish runs), after any change
  still being written. The Site tab holds two documents (`also`): each that has a change is published.
*/
import {useEffect, useRef, useState} from 'react'
import {useDocumentOperation} from 'sanity'
import {RButton} from './button'
import {FAINT} from './buttonStyle'
import {publishProblem} from './pages/newPage'
import type {Problem} from './pages/newPage'
import {say} from './pages/saving'

type Target = {id: string; type: string; hasDraft: boolean}

export function PublishButton({id, type, hasDraft, also, problem = null, check, idle, onBlocked}: Target & {
  also?: Target
  /** what is missing (no title, no address): the press shows it instead of publishing */ problem?: string | null
  check?: () => Promise<string | null>
  idle: () => Promise<boolean>
  onBlocked?: () => void
}) {
  const first = useDocumentOperation(id, type).publish
  const second = useDocumentOperation(also?.id ?? id, also?.type ?? type).publish
  /* the newest of each, whenever the press gets to it */
  const now = useRef<{targets: (Target & {op: typeof first})[]; check?: () => Promise<string | null>}>({targets: []})
  now.current = {targets: [{id, type, hasDraft, op: first}, ...(also ? [{...also, op: second}] : [])], check}
  /* off with no title or address, but still pressable: the press shows which box needs changing */
  const off = !!problem || !now.current.targets.some((t) => t.hasDraft && !t.op.disabled)
  const press = async () => {
    /* what is on the page, never the words before a change that is not saved yet */
    if (!(await idle())) return
    const wrong = now.current.check ? await now.current.check().catch(() => { say('Not published: no connection'); return undefined }) : null
    if (wrong === undefined) return
    if (wrong) { onBlocked?.(); return }
    for (let n = 0; n < now.current.targets.length; n++) {
      if (!now.current.targets[n].hasDraft) continue
      /* Studio hears of the draft a moment after it is saved */
      for (let i = 0; i < 30 && now.current.targets[n].op.disabled; i++) await new Promise((r) => setTimeout(r, 100))
      if (now.current.targets[n].op.disabled) { say('Not published yet: try again in a moment'); return }
      now.current.targets[n].op.execute()
    }
  }
  /* faint when there is nothing to publish; with something missing it is still pressed, to say what */
  return <RButton variant="primary" data-publish disabled={off && !problem} data-off={off || undefined} style={off && problem ? {background: 'none', color: FAINT} : undefined} onClick={() => { void press() }}>Publish</RButton>
}

/** What stops a page or a piece being published: no title, or an address that is missing or taken. */
export function useProblem(client: any, doc: any): Problem {
  const [problem, setProblem] = useState<Problem>(null)
  useEffect(() => {
    let live = true
    if (doc) publishProblem(client, doc).then((p) => { if (live) setProblem(p) }).catch(() => {})
    else setProblem(null)
    return () => { live = false }
  }, [client, doc?._id, doc?.title, doc?.slug?.current, doc?.category])
  return problem
}
