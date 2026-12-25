/*
  Publish for one document, in Pages and Pieces alike: the document's own publish operation (what Structure's Publish
  runs), after any change still being written.
*/
import {useEffect, useRef, useState} from 'react'
import {useClient, useDocumentOperation} from 'sanity'
import {RButton} from '../button'
import {FAINT} from '../buttonStyle'
import {publishProblem} from './newPage'
import type {Problem} from './newPage'
import {say} from './saving'

export function PublishButton({id, doc, problem, hasDraft, idle, onBlocked}: {id: string; doc: any; problem: Problem; hasDraft: boolean; idle: () => Promise<boolean>; onBlocked: () => void}) {
  const {publish} = useDocumentOperation(id, doc._type)
  const op = useRef(publish)
  op.current = publish
  const client = useClient({apiVersion: '2024-01-01'})
  const latest = useRef(doc)
  latest.current = doc
  /* off with no title or address, but still pressable: the press shows which box needs changing */
  const off = !!problem || !hasDraft || !!publish.disabled
  const press = async () => {
    /* what is on the page, never the words before a change that is not saved yet */
    if (!(await idle())) return
    const wrong = await publishProblem(client, latest.current).catch(() => { say('Not published: no connection'); return undefined })
    if (wrong === undefined) return
    if (wrong) { onBlocked(); return }
    /* Studio hears of the draft a moment after it is saved */
    for (let i = 0; i < 30 && op.current.disabled; i++) await new Promise((r) => setTimeout(r, 100))
    if (op.current.disabled) { say('Not published yet: try again in a moment'); return }
    op.current.execute()
  }
  /* faint when there is nothing to publish; with something missing it is still pressed, to say what */
  return <RButton variant="primary" data-publish disabled={off && !problem} data-off={off || undefined} style={off && problem ? {background: 'none', color: FAINT} : undefined} onClick={() => { void press() }}>Publish</RButton>
}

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
