/*
  PIECES: every unpublished piece in what is showing, published one after another, with the same rules as one in Pages
  (newPage.ts: a title, and for all but a sketch a free address). A piece another hangs off goes first, so what points at
  it has something to point at.
*/
import {publishProblem} from '../pages/newPage'
import {saveNow} from '../pages/saving'

/* The published copy is the draft under the plain id, and the draft goes: what Studio's own Publish does. A pointer at
   something that was not published yet was written as a weak one, and is made a full one here. */
const strong = (ref: any) => { if (!ref) return ref; const {_weak, _strengthenOnPublish, ...full} = ref; return _strengthenOnPublish ? full : ref }

/** Publishes what it can; returns why the others were not, in plain words. */
export async function publishAll(client: any, ids: string[]): Promise<string[]> {
  const rows: any[] = await client.fetch(`*[_id in $all]`, {all: ids.flatMap((id) => [id, `drafts.${id}`])})
  const by = (id: string) => rows.find((r) => r._id === id)
  const order: string[] = []
  const seen = new Set<string>()
  const put = (id: string) => {
    if (seen.has(id)) return
    seen.add(id)
    const parent = by(`drafts.${id}`)?.parentBrand?._ref
    if (parent && ids.includes(parent)) put(parent)
    order.push(id)
  }
  ids.forEach(put)
  const not: string[] = []
  for (const id of order) {
    const name = by(`drafts.${id}`)?.title || 'Untitled'
    if (!(await saveNow(id))) { not.push(`${name} is not saved yet`); continue }
    const draft = (await client.fetch(`*[_id in [$d]]`, {d: `drafts.${id}`}))[0]
    if (!draft) continue
    const wrong = await publishProblem(client, draft)
    if (wrong) { not.push(wrong === 'title' ? `a piece has no title` : `${name} needs an address of its own`); continue }
    const {_rev, _updatedAt, _createdAt, ...body} = draft
    const whole = {...body, _id: id, _createdAt: by(id)?._createdAt ?? _createdAt, ...(body.parentBrand ? {parentBrand: strong(body.parentBrand)} : {})}
    try {
      await client.transaction().createOrReplace(whole).delete(`drafts.${id}`).commit()
    } catch { not.push(`${name} could not be published. Publish what it belongs to first`) }
  }
  return not
}
