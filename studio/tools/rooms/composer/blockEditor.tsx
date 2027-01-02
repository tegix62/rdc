/* Each block's own editor, right under its row: what you drop or type here is what the page shows. */
import type {ReactNode} from 'react'
import {Box, Flex, Select, Stack, Text} from '@sanity/ui'
import {setOf, type BlockSpec} from '../../../../src/lib/rooms/deck/blocks'
import {RButton} from '../../button'
import {NoteFields, Typed} from '../BlockWording'
import {LoomField} from '../UpdateForm'
import {DropZone, SketchDrop} from '../SketchDrop'
import {FromSite} from '../FromSite'
import {MoodBoardPicker, type Pick} from '../MoodBoardPicker'
import {Tick} from '../Tick'
import {COPY} from '../ui/copy'
import {BLOCK_NAME, nameAmong} from '../blocksUi'
import {moveToMedia} from '../mediaOps'
import {ForYou} from '../ForYou'
import type {WordsAt} from '../previewWords'
import type {Env, Item, NoteRow} from './types'
import type {Update} from './useUpdate'

export function blockEditor({env, roomId, u, shown, setBlock, disclaimer, loom, sketches, files, questions, picksOf, become, free}: {
  env: Env; roomId: number
  /** the update, loaded */
  u: Update & {full: NonNullable<Update['full']>; upd: NonNullable<Update['upd']>; d: NonNullable<Update['d']>}
  /** words as they stand, typing on the preview included */
  shown: (at: WordsAt) => string
  setBlock: (id: string, patch: Partial<BlockSpec>) => unknown
  disclaimer: string; loom: Item | null; sketches: Item[]; files: Item[]; questions: NoteRow[]; picksOf: Pick[]
  /** an empty Media becomes the video or the mood board */
  become: (b: BlockSpec, type: 'board' | 'video') => unknown
  /** the update shows none of this kind yet */
  free: (type: 'board' | 'video') => boolean
}) {
  const {api, sure, onFail} = env
  const {full, upd, roomUrl, commit, direct, patchRow, reload, remember, setBusy, changePicks, liveOk} = u
  const published = upd.status === 'published'
  const deck = !!full.room.deck // no client: nothing to pick, no video or mood board to bring in
  const mediaOf = (b: BlockSpec) => sketches.filter((i) => setOf(u.d.blocks, i.number)?.id === b.id)
  const setLoom = (url: string) => direct(async () => {
      const form = new FormData()
      form.set('phaseId', String(upd.phase_id))
      form.set('kind', 'loom')
      form.set('url', url)
      form.set('updateId', String(upd.id))
      const it = await api<{id: number}>(`${roomUrl}/items`, {method: 'POST', body: form})
      await api(`/updates/${upd.id}`, {method: 'PATCH', json: {loom_item_id: it.id}})
      if (!published) remember({loom_item_id: upd.loom_item_id ?? null})
  })
  const justifyTick = (b: BlockSpec) => <Tick data-justify="" label={COPY.blocks.justify} on={!!b.justify} onChange={(on) => setBlock(b.id, {justify: on || undefined})} />
  return (b: BlockSpec): ReactNode => {
    switch (b.type) {
      case 'words':
        return <Stack gap={3}><Typed label={BLOCK_NAME.words} hideLabel multiline rows={6} value={shown('words')} onCommit={(v) => commit({words: v})} placeholder={deck ? 'Your words. A blank line starts a new paragraph.' : 'What this update is, in your words. A blank line starts a new paragraph.'} />{justifyTick(b)}</Stack>
      case 'next':
        return <Typed label={BLOCK_NAME.next} hideLabel multiline value={shown('next')} onCommit={(v) => commit({next: v})} placeholder="What happens next, in your words." />
      case 'video':
        return (
          <LoomField url={loom?.url ?? null} onFail={onFail} onSet={setLoom}
            onRemove={() => patchRow({loom_item_id: null})} />
        )
      case 'set':
        return (
          <Stack gap={3}>
            <SketchDrop deck={deck} env={env} roomId={roomId} phaseId={upd.phase_id} updateId={upd.id} sent={published} items={mediaOf(b)} all={sketches} into={b.items ? b.id : undefined}
              others={u.d.blocks.filter((x) => x.type === 'set' && x.id !== b.id).map((x) => ({id: x.id, label: nameAmong(u.d.blocks, x)}))} onSend={(ns, to) => u.commit({blocks: moveToMedia(u.d.blocks, ns, to)})} disclaimer={disclaimer}
              onChanged={reload} confirmLive={liveOk} />
            <FromSite env={env} place={{roomId, updateId: upd.id, slot: 'sketches', into: b.items ? b.id : undefined}} phaseId={upd.phase_id} disclaimer={disclaimer} before={published ? liveOk : undefined}
              onAdding={mediaOf(b).length ? undefined : () => setBlock(b.id, {numbers: false})} />
            {!deck && mediaOf(b).length > 0 && <Tick data-can-pick="" label={COPY.blocks.canPick} on={b.pick !== false} onChange={(on) => setBlock(b.id, {pick: on ? undefined : false})} />}
            {mediaOf(b).length > 0 && <Tick data-numbers="" label={COPY.blocks.numbers} on={b.numbers !== false} onChange={(on) => setBlock(b.id, {numbers: on ? undefined : false})} />}
            {deck && mediaOf(b).length > 0 && <Tick data-crop="" label={COPY.blocks.crop} on={!!b.crop} onChange={(on) => setBlock(b.id, {crop: on || undefined})} />}
            {/* empty, it can be a video or the mood board instead: an update shows one of each */}
            {!deck && !mediaOf(b).length && (b.items || u.d.setSource !== 'board') && (
              <>
                {free('video') && <LoomField url={null} onFail={onFail} onSet={async (url) => { become(b, 'video'); await setLoom(url) }} onRemove={async () => {}} />}
                {free('board') && <div><RButton data-mood-board onClick={() => become(b, 'board')}>{COPY.blocks.moodBoard}</RButton></div>}
              </>
            )}
          </Stack>
        )
      case 'board':
        return (
          <MoodBoardPicker env={env} roomId={roomId} phaseId={upd.phase_id} channel={full.room.arena_channel ?? ''} arena={full.board ?? []}
            images={full.items.filter((i) => !i.deleted && i.kind === 'image')} picks={picksOf}
            onPicks={changePicks}
            onChannel={async (url) => { try { await api(roomUrl, {method: 'PATCH', json: {arena_channel: url || null}}); await reload() } catch (e) { onFail(e) } }}
            onRefresh={async () => {
              setBusy('Reading Are.na')
              try {
                // a big channel copies in runs of a few dozen (one server request can't fetch 300 images): ask again until done
                for (let run = 0; run < 100; run++) {
                  const r = await api<{result: string; left: number; board: unknown[]}>(`${roomUrl}/arena/refresh`, {method: 'POST', json: {}})
                  if (r.result === 'failed') throw new Error('Are.na didn’t answer properly; what was copied so far stays.')
                  if (r.result !== 'partial') break
                  setBusy(`Copying from Are.na: ${r.board.length} of ${r.board.length + r.left}`)
                }
                await reload()
              } catch (e) { onFail(e) } finally { setBusy('') }
            }}
            onChanged={reload} />
        )
      case 'questions':
        return (
          <ForYou updateId={upd.id} questions={questions} sent={published}
            onAdd={(body) => direct(() => api(`${roomUrl}/notes`, {method: 'POST', json: {kind: 'decision', source: 'call', body, phaseId: upd.phase_id, updateId: upd.id, isQuestion: true}}))}
            onAnswer={async (id, answer) => { try { await api(`/notes/${id}/answer`, {method: 'POST', json: {answer}}); await reload() } catch (e) { onFail(e) } }}
            onRemove={async (id) => { if (await sure('Remove this question?', 'Remove')) await direct(() => api(`/notes/${id}`, {method: 'DELETE'})) }} />
        )
      case 'files':
        return (
          <Stack gap={2}>
            <DropZone env={env} roomId={roomId} phaseId={upd.phase_id} updateId={upd.id} kind="file" attr={{'data-files-drop': ''}}
              button="Add final files" idle="Drop final files here, or click to choose. The client downloads them as they are." before={published ? liveOk : undefined} onDone={reload} />
            {files.map((f) => (
              <Flex key={f.id} gap={2} align="center">
                <Box flex={1}><Text size={1}>{f.caption || `File ${f.number}`}</Text></Box>
                <RButton small variant="quiet" takesAway onClick={async () => { if (published || (await sure(`Remove “${f.caption || `File ${f.number}`}”?`, 'Remove'))) direct(() => api(`/items/${f.id}`, {method: 'DELETE'})) }}>Remove</RButton>
              </Flex>
            ))}
          </Stack>
        )
      case 'note':
        return <Stack gap={3}><NoteFields block={{...b, heading: shown(`note:${b.id}:heading`), text: shown(`note:${b.id}:text`)}} onChange={(patch) => setBlock(b.id, patch)} />{justifyTick(b)}</Stack>
      case 'quote':
        return (
          <Select aria-label="Quote from the client" value={String(upd.quote_note_id ?? '')} onChange={(e) => patchRow({quote_note_id: e.currentTarget.value ? Number(e.currentTarget.value) : null})}>
            <option value="">No quote</option>
            {full.notes.filter((n) => !n.supersededBy && !n.is_question).map((n) => <option key={n.id} value={n.id}>{n.body.slice(0, 80)}</option>)}
          </Select>
        )
      default:
        return null
    }
  }
}
