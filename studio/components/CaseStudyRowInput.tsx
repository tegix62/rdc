import {useEffect, useState} from 'react'
import {set, unset, useClient, type ArrayOfObjectsInputProps} from 'sanity'

/*
  THE CASE STUDY ROW'S PICKER, PLAIN (Site Settings > Homepage).

  Sanity's reference picker opens a pop-up under its field. On an iPhone that
  pop-up lands behind the keyboard or below the screen, so typing finds
  nothing and the chevron "does nothing" (Chris, on Safari - the Work grid
  picker failed the same way). The same thing happened to the page builder's
  add menu, and the cure there was a native <select> (BlockMenu.tsx). This is
  that cure: the picks as a short list with up, down and remove, and a native
  select to add one of the projects not yet in it. Only the 5 or so case
  studies are offered, so there is nothing to search.

  It writes the same data as the reference array (an array of references), so
  the site's query is unchanged.
*/
type Study = {_id: string; title: string}
type Ref = {_key: string; _type: 'reference'; _ref: string}

const box = {border: '1px solid var(--card-border-color)', background: 'var(--card-bg-color)', color: 'var(--card-fg-color)'}
const small = {font: 'inherit', fontSize: 13, minHeight: 40, minWidth: 40, padding: '0 10px', borderRadius: 0, cursor: 'pointer', ...box}

/*
  The same picker for the homepage's Work grid (any case study or piece, up to
  12): its Sanity picker failed on iOS Safari the same way and left an empty
  slot that blocked Publish.
*/
export const CaseStudyRowInput = (props: ArrayOfObjectsInputProps) => <PlainReferenceList {...props} max={5} projectsOnly />
export const WorkGridInput = (props: ArrayOfObjectsInputProps) => <PlainReferenceList {...props} max={12} />

function PlainReferenceList(props: ArrayOfObjectsInputProps & {max: number; projectsOnly?: boolean}) {
  const {max: MAX, projectsOnly} = props
  const {value, onChange, readOnly} = props
  const client = useClient({apiVersion: '2024-01-01'})
  const [studies, setStudies] = useState<Study[]>([])
  useEffect(() => {
    let live = true
    client
      .fetch<Study[]>(`*[_type == "caseStudy" ${projectsOnly ? '&& pageType == "Case Study" ' : ''}&& !(_id in path("drafts.**"))] | order(title asc){_id, title}`)
      .then((list) => live && setStudies(list))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [client, projectsOnly])

  const picks = ((value ?? []) as unknown as Ref[]).filter((r) => r?._ref)
  /*
    An empty slot left by Sanity's old picker (an item with no project in it)
    is what shows the red "Must be a reference to a document" and blocks
    Publish. Drop it as soon as the field opens.
  */
  const stored = ((value ?? []) as unknown as Ref[]).length
  useEffect(() => {
    if (!readOnly && stored !== picks.length) onChange(picks.length ? set(picks) : unset())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored, picks.length, readOnly])
  const name = (ref: string) => studies.find((s) => s._id === ref)?.title ?? 'Loading...'
  const write = (next: Ref[]) => onChange(next.length ? set(next) : unset())
  const move = (i: number, by: number) => {
    const next = [...picks]
    const [item] = next.splice(i, 1)
    next.splice(i + by, 0, item)
    write(next)
  }
  const add = (id: string) => {
    const key = Math.random().toString(36).slice(2, 12)
    write([...picks, {_key: key, _type: 'reference', _ref: id}])
  }
  const left = studies.filter((s) => !picks.some((p) => p._ref === s._id))

  return (
    <div style={{display: 'grid', gap: 6}}>
      {picks.map((p, i) => (
        <div key={p._key} style={{display: 'flex', gap: 4, alignItems: 'stretch'}}>
          <div style={{...box, flex: 1, minWidth: 0, padding: '8px 10px', fontSize: 14, display: 'flex', alignItems: 'center'}}>
            {i + 1}. {name(p._ref)}
          </div>
          {!readOnly && (
            <>
              <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} style={small}>↑</button>
              <button type="button" aria-label="Move down" disabled={i === picks.length - 1} onClick={() => move(i, 1)} style={small}>↓</button>
              <button type="button" aria-label="Remove" onClick={() => write(picks.filter((_, j) => j !== i))} style={small}>✕</button>
            </>
          )}
        </div>
      ))}
      {!readOnly && picks.length < MAX && left.length > 0 && (
        <select
          aria-label="Add a case study to the row"
          value=""
          onChange={(e) => e.currentTarget.value && add(e.currentTarget.value)}
          style={{...small, width: '100%', textAlign: 'left'}}
        >
          <option value="" disabled>
            + Add a case study ▾
          </option>
          {left.map((s) => (
            <option key={s._id} value={s._id}>
              {s.title}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
