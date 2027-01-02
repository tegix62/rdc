/* Sending: the button's work, who it is for when there is nobody yet, and the two bars Send sits in. */
import {useRef, useState} from 'react'
import {Box, Flex, Text} from '@sanity/ui'
import type {BlockSpec} from '../../../../src/lib/rooms/deck/blocks'
import {NEW_NOTE} from '../../../../src/lib/rooms/deck/elements'
import {IconButton, RButton} from '../../button'
import {COLOR, FONT} from '../../look'
import {LinkDialog} from '../LinkDialog'
import {COPY} from '../ui/copy'
import {toRow, waiting} from '../keptChanges'
import type {Env, Full, UpdateRow} from './types'
import type {Update} from './useUpdate'

/** Whether "Who is this for?" is open, and who it added. */
export function useWhoFor() {
  const [whoFor, setWhoFor] = useState(false)
  const added = useRef<{name: string; link: string} | null>(null)
  return {whoFor, setWhoFor, added}
}

export function sending({env, u, blocks, hidden, who: {setWhoFor}, onChanged}: {
  env: Env; u: Update & {upd: NonNullable<Update['upd']>}; blocks: BlockSpec[]; hidden: Set<string>; who: ReturnType<typeof useWhoFor>; onChanged?: () => void
}) {
  const {api, sure, onFail} = env
  const {upd, roomUrl, saveFirst, sendDraft, setUpd, setFull, setDirty, steps, asSent} = u
  const published = upd.status === 'published'
  return async () => {
    try {
      if (!published) await saveFirst()
      // sketches whose full original has not arrived are complete for the client, but Chris should know before sending
      // read afresh: a batch may be running, and the page's copy is only as new as the last stop
      const nowItems = (await api<Full>(roomUrl)).items
      const waitingOriginals = nowItems.filter((i) => !i.deleted && i.update_id === upd.id && i.kind === 'sketch' && i.originalSaved === false).length
      if (waitingOriginals && !(await sure(waitingOriginals === 1 ? COPY.upload.sendWaitingOne : COPY.upload.sendWaiting.replace('{n}', String(waitingOriginals)), COPY.upload.sendAnyway))) return
      if (published) {
        // what was saved elsewhere since these were made is newer: they do not go over it
        const now = (await api<UpdateRow[]>(`${roomUrl}/updates`)).find((u) => u.id === upd.id)
        const w = (now ? waiting.over(upd.id, now) : waiting.get(upd.id)) ?? {}
        if (Object.keys(w).length) await api(`/updates/${upd.id}`, {method: 'PATCH', json: toRow(w)})
        waiting.delete(upd.id)
        asSent.current = steps.current.undo.length
        setDirty(false)
        setUpd(await api<UpdateRow>(`/updates/${upd.id}`, {method: 'PATCH', json: {}}))
      } else {
        // nobody to send it to yet: ask who it is for, then send (the dialog does both)
        // read the room afresh: people may have been added or revoked from the bar below or the header since this opened
        const fresh = await api<Full>(roomUrl)
        setFull(fresh)
        const people = (fresh.people ?? []).filter((p) => !p.revoked)
        if (!people.length) return setWhoFor(true)
        const names = people.map((p) => p.name)
        const to = names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join(' and ')
        /* a new text nobody wrote in would go to them as it stands: say so where it can still be stopped */
        const unwritten = blocks.some((b) => b.type === 'note' && !hidden.has(b.id) && Object.values(NEW_NOTE).some((w) => w === b.heading || w === b.text)) ? ' One text still says “Write here.” or “New text”.' : ''
        if (!(await sure(`Send Update ${upd.number} to ${to}? They see it at once.${unwritten}`, 'Send'))) return
        setUpd(await sendDraft())
        asSent.current = steps.current.undo.length
      }
      onChanged?.()
    } catch (e) { onFail(e) }
  }
}

export function WhoFor({env, u, who: {setWhoFor, added}, onChanged}: {env: Env; u: Update & {upd: NonNullable<Update['upd']>}; who: ReturnType<typeof useWhoFor>; onChanged?: () => void}) {
  const {api, onFail} = env
  const {upd, roomUrl, sendDraft, setUpd, loadFull, steps, asSent} = u
  return (
    <LinkDialog title="Who is this for?" hint={`Update ${upd.number} goes to them, with their own link to the room.`} action="Add and send" onClose={() => { added.current = null; setWhoFor(false) }}
      onSubmit={async (name, email) => {
        try {
          // added, then the send failed: trying again sends to the person already added, not a second one
          const r = added.current?.name === name ? added.current : {...(await api<{link: string}>(`${roomUrl}/people`, {method: 'POST', json: {name, email: email || undefined}})), name}
          added.current = r
          setUpd(await sendDraft())
          asSent.current = steps.current.undo.length
          await loadFull()
          onChanged?.()
          return {name, link: r.link}
        } catch (e) { onFail(e); return null }
      }} />
  )
}

type Bar = {published: boolean; dirty: boolean; date: string | null; publish: () => unknown; /** nothing is ever sent */ deck?: boolean}

/** The footer of the form on a computer: what sending does, always in view. */
export function SendFooter({published, dirty, date, publish}: Bar) {
  return (
    <Flex data-send align="center" gap={3} padding={3} style={{position: 'sticky', bottom: 0, flex: 'none', zIndex: 3, background: published && dirty ? COLOR.gray : COLOR.white, borderTop: `1px solid ${COLOR.ink}`}}>
      <Box flex={1}>
        <Text size={1}>
          {published ? (dirty ? 'Sent. Your changes show only here until you send them.' : `Sent ${date ?? ''}`.trim()) : 'A draft. The client can’t see it yet.'}
        </Text>
      </Box>
      {(!published || dirty) && (
        <RButton small variant="primary" onClick={publish}>{published ? 'Send changes' : 'Send to client'}</RButton>
      )}
    </Flex>
  )
}

/** On a phone the bar is at the foot of the screen: Contents, the plus (on the client's phone view), and Send. It is data-send too, as the desktop footer is. */
export function PhoneSendBar({deck, published, dirty, date, publish, contents, onContents, onAdd}: Bar & {contents: boolean; onContents: () => void; onAdd?: (at: {left: number; top: number}) => void}) {
  return (
    <Flex data-phone-bar data-send={deck ? undefined : true} align="center" gap={3} style={{position: 'sticky', bottom: 0, zIndex: 4, flex: 'none', marginTop: 'auto', background: COLOR.white, padding: '8px 16px 14px 4px'}}>
      <Flex flex="none" align="center">
        <RButton data-contents aria-pressed={contents} title={COPY.layout.contentsTitle} onClick={onContents} style={{height: 48}}>{COPY.layout.contents}</RButton>
        {onAdd && <IconButton icon="plus" label={COPY.blocks.add} data-add="" onPress={(e?: {currentTarget: Element}) => { const r = e?.currentTarget.getBoundingClientRect(); onAdd({left: r ? r.left + r.width / 2 : 200, top: r?.top ?? window.innerHeight}) }} />}
      </Flex>
      {deck ? null : (!published || dirty) ? (
        <RButton variant="primary" style={{flex: 1}} onClick={publish}>{published ? COPY.bar.sendChanges : COPY.bar.send}</RButton>
      ) : (
        <Box flex={1}><span style={{fontFamily: FONT.head, fontSize: 15, lineHeight: '20px', color: COLOR.ink}}>{`${COPY.bar.sent} ${date ?? ''}`.trim()}</span></Box>
      )}
    </Flex>
  )
}
