/*
  THE WORDS PANEL (blocks spec §3, mockup C): everything about a room's words
  and order that is not one update. The room's running order (what each new
  update starts from), the template's setups, the phases, the chrome words (the
  Menu button and the rest, in one group), and the look.
*/
import {useCallback, useEffect, useState} from 'react'
import {Box, Flex, Select, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {REPEATABLE, defaultOrder, parseBlocks, WORDING, type BlockSpec} from '../../../src/lib/rooms/deck/blocks'
import {DEFAULT_LABELS, parseDeck, type DeckSettings, type LabelKey} from '../../../src/lib/rooms/deckData'
import {BlockList} from './BlockList'
import {BlockWording, NoteFields} from './BlockWording'
import {WordingField} from './WordingField'
import {SUGGESTIONS, suggestionsFor} from '../../../src/lib/rooms/deck/suggestions'
import {choiceTypes, newBlock} from './blocksUi'
import type {Env} from './Composer'
import {RButton} from '../button'
import {Icon} from '../icons'

type Room = Record<string, any> & {id: number; status: string}
type Phase = {id: number; name: string; status: string}
type Setup = {id: string; name: string; blocks: BlockSpec[]; hand?: Record<string, unknown>}

const BLOCK_KEYS = new Set(Object.values(WORDING).flat())
/** The words the deck draws around the blocks: everything no block type rewords. */
const CHROME = (Object.keys(DEFAULT_LABELS) as LabelKey[]).filter((k) => !BLOCK_KEYS.has(k))

const LOOK: {key: keyof DeckSettings; name: string; options: [string, string][]}[] = [
  {key: 'lattice', name: 'Grid', options: [['six', 'Six columns'], ['rail', 'Times'], ['gerstner', 'Gerstner'], ['room', 'Room']]},
  {key: 'type', name: 'Type', options: [['display', 'Display'], ['two', 'Two sizes'], ['one', 'One size']]},
  {key: 'inside', name: 'Inside a set', options: [['dealt', 'Dealt'], ['grid', 'Grid'], ['cluster', 'Cluster'], ['gather', 'Gather'], ['gatherL', 'Gather, lead left'], ['gatherR', 'Gather, lead right'], ['large', '6 to a page']]},
  {key: 'media', name: 'Pictures on their own page', options: [['0', 'None'], ['1', 'One'], ['2', 'Two'], ['3', 'Three'], ['4', 'Four'], ['-3', 'Three, side by side']]},
]

function Group({title, hint, children}: {title: string; hint?: string; children: React.ReactNode}) {
  return (
    <Stack gap={3} paddingTop={3} style={{borderTop: '1px solid var(--card-border-color)'}}>
      <Stack gap={1}>
        <Text size={1} weight="semibold">{title}</Text>
        {hint && <Text size={0} muted>{hint}</Text>}
      </Stack>
      {children}
    </Stack>
  )
}

export function WordsPanel({env, roomId, onChanged, noStages}: {env: Env; roomId: number; onChanged: () => void; noStages?: boolean}) {
  const {api, sure, ask, onFail} = env
  const [room, setRoom] = useState<Room | null>(null)
  const [phases, setPhases] = useState<Phase[]>([])
  const [tpl, setTpl] = useState<string | null>(null)
  const [setups, setSetups] = useState<Setup[]>([])
  const [saved, setSaved] = useState<Record<string, string[]>>({})
  const [openSetup, setOpenSetup] = useState<string | null>(null)
  const [openBlock, setOpenBlock] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  const load = useCallback(async () => {
    try {
      const [f, tpls] = await Promise.all([api<{room: Room; phases: Phase[]}>(`/rooms/${roomId}`), api<{id: number; name: string}[]>('/templates')])
      const name = tpls.find((t) => t.id === f.room.template_id)?.name ?? null
      setRoom(f.room)
      setPhases(f.phases)
      setTpl(name)
      if (name) {
        const [su, sg] = await Promise.all([api<Setup[]>(`/templates/${encodeURIComponent(name)}/setups`), api<Record<string, string[]>>(`/templates/${encodeURIComponent(name)}/suggestions`)])
        setSetups(su)
        setSaved(sg)
      }
    } catch (e) { onFail(e) }
  }, [api, roomId, onFail])
  useEffect(() => void load(), [load])

  if (!room) return <Text size={1} muted>Loading</Text>

  const status = room.status === 'closed' ? 'closed' : 'active'
  const roomOrder = parseBlocks(room.order_json) ?? defaultOrder(status)
  const patchRoom = async (fields: Record<string, unknown>) => {
    try {
      await api(`/rooms/${roomId}`, {method: 'PATCH', json: fields})
      setRoom({...room, ...fields})
      onChanged()
    } catch (e) { onFail(e) }
  }
  const putSetups = async (next: Setup[]) => {
    if (!tpl) return
    try { setSetups(await api(`/templates/${encodeURIComponent(tpl)}/setups`, {method: 'PUT', json: {setups: next}})) } catch (e) { onFail(e) }
  }
  const saveSuggestion = async (key: string, text: string) => {
    if (!tpl) return
    try { setSaved(await api(`/templates/${encodeURIComponent(tpl)}/suggestions`, {method: 'PUT', json: {suggestions: {...saved, [key]: [...(saved[key] ?? []), text]}}})) } catch (e) { onFail(e) }
  }

  /** The list, its add and remove, for any running order. */
  const listFor = (blocks: BlockSpec[], set: (b: BlockSpec[]) => void, open: string | null, setOpen: (id: string | null) => void) => (
    <BlockList blocks={blocks} open={open} onOpen={setOpen} info={() => ({summary: '', empty: false})} onChange={set}
      onAdd={(choice) => { const next = choiceTypes(choice, blocks).reduce((list, t) => (!REPEATABLE.includes(t) && list.some((x) => x.type === t) ? list : [...list, newBlock(list, t)]), blocks); set(next); if (next.length > blocks.length) setOpen(next[blocks.length].id) }}
      onRemove={async (b) => {
        if (b.type === 'note' && (b.heading || b.text) && !(await sure('Remove this note? Its words are deleted.', 'Remove'))) return
        set(blocks.filter((x) => x.id !== b.id))
      }}
      body={(b) => (
        <>
          {b.type === 'note' && <NoteFields block={b} onChange={(patch) => set(blocks.map((x) => (x.id === b.id ? {...x, ...patch} : x)))} />}
          <BlockWording block={b} saved={saved} onSaveSuggestion={saveSuggestion} onBlock={(nb) => set(blocks.map((x) => (x.id === b.id ? nb : x)))} />
        </>
      )} />
  )

  const phaseMove = async (i: number, to: number) => {
    const ids = phases.map((p) => p.id)
    const [x] = ids.splice(i, 1)
    ids.splice(to, 0, x)
    try { setPhases(await api(`/rooms/${roomId}/phases/order`, {method: 'POST', json: {ids}})); onChanged() } catch (e) { onFail(e) }
  }

  const labels: Record<string, string> = (() => { try { return JSON.parse(room.labels_json || '{}') } catch { return {} } })()
  const setLabel = (key: string, v: string) => {
    const next = {...labels}
    if (v) next[key] = v
    else delete next[key]
    patchRoom({labels_json: JSON.stringify(next)})
  }
  const deck = parseDeck(room.deck_json)
  const q = filter.trim().toLowerCase()

  return (
    <Stack gap={4} data-words>
      <Group title="Running order" hint="What every new update in this room starts from. An update can still change its own.">
        <div data-room-order>{listFor(roomOrder, (b) => patchRoom({order_json: JSON.stringify(b)}), openBlock, setOpenBlock)}</div>
      </Group>

      <Group title="Setups" hint={tpl ? `Saved running orders from the “${tpl}” template. A new update can start from any of them; the room’s order above is always one.` : ''}>
        <Stack gap={2}>
          {setups.length === 0 && <Text size={1} muted>None yet. “Save as setup” in an update keeps its order here.</Text>}
          {setups.map((s) => (
            <Stack key={s.id} gap={2} data-setup={s.id}>
              <Flex gap={2} align="center">
                <Text size={1} weight="medium">{s.name}</Text>
                <Text size={0} muted>{s.blocks.length} blocks</Text>
                <Box flex={1} />
                <RButton small variant="quiet" onClick={() => setOpenSetup(openSetup === s.id ? null : s.id)}>{openSetup === s.id ? 'Close' : 'Edit'}</RButton>
                <RButton small variant="quiet" onClick={async () => {
                  const name = (await ask('Setup name', s.name))?.trim()
                  if (name && name !== s.name) putSetups(setups.map((x) => (x.id === s.id ? {...x, name} : x)))
                }}>Rename</RButton>
                <RButton small variant="quiet" takesAway onClick={async () => (await sure(`Delete the setup “${s.name}”? Updates already made from it keep their order.`, 'Delete')) && putSetups(setups.filter((x) => x.id !== s.id))}>Delete</RButton>
              </Flex>
              {openSetup === s.id && listFor(s.blocks, (b) => putSetups(setups.map((x) => (x.id === s.id ? {...x, blocks: b} : x))), openBlock, setOpenBlock)}
            </Stack>
          ))}
          <Flex><RButton small disabled={!tpl} onClick={async () => {
            const name = (await ask('Name this setup'))?.trim()
            if (name) putSetups([...setups, {id: `s${Date.now().toString(36)}`, name, blocks: roomOrder.map((b) => ({...b}))}])
          }}>New setup</RButton></Flex>
        </Stack>
      </Group>

      {!noStages && <Group title="Phases" hint="The steps of the job, in order. A phase with updates, sketches or notes in it stays; so does the current one.">
        <Stack gap={1}>
          {phases.map((p, i) => (
            <Flex key={p.id} gap={2} align="center" data-phase={p.id}>
              <Text size={1} weight={p.status === 'current' ? 'semibold' : 'regular'}>{p.name}</Text>
              <Text size={0} muted>{p.status === 'current' ? 'current' : p.status === 'done' ? 'done' : ''}</Text>
              <Box flex={1} />
              <RButton small variant="quiet" aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => phaseMove(i, i - 1)}><Icon name="up" size={18} /></RButton>
              <RButton small variant="quiet" aria-label={`Move ${p.name} down`} disabled={i === phases.length - 1} onClick={() => phaseMove(i, i + 1)}><Icon name="down" size={18} /></RButton>
              <RButton small variant="quiet" onClick={async () => {
                const name = (await ask('Phase name', p.name))?.trim()
                if (name && name !== p.name) try { await api(`/phases/${p.id}`, {method: 'PATCH', json: {name}}); await load(); onChanged() } catch (e) { onFail(e) }
              }}>Rename</RButton>
              <RButton small variant="quiet" takesAway onClick={async () => {
                if (!(await sure(`Remove the phase “${p.name}”?`, 'Remove'))) return
                try { await api(`/phases/${p.id}`, {method: 'DELETE'}); await load(); onChanged() } catch (e) { onFail(e) }
              }}>Remove</RButton>
            </Flex>
          ))}
          <Flex><RButton small onClick={async () => {
            const name = (await ask('New phase name'))?.trim()
            if (name) try { await api(`/rooms/${roomId}/phases`, {method: 'POST', json: {name}}); await load(); onChanged() } catch (e) { onFail(e) }
          }}>Add phase</RButton></Flex>
        </Stack>
      </Group>}

      <Group title="Words around the pictures" hint="The Menu button and the rest of what the room says that no block owns. Leave one as it is to keep the default.">
        <RoomsTextInput fontSize={1} padding={2} placeholder="Find a word" aria-label="Find a word" value={filter} onChange={(e) => setFilter(e.currentTarget.value)} />
        <Stack gap={3} style={{maxHeight: 420, overflow: 'auto'}}>
          {CHROME.filter((k) => !q || k.toLowerCase().includes(q) || DEFAULT_LABELS[k].toLowerCase().includes(q)).map((k) => (
            <WordingField key={k} labelKey={k} value={labels[k] ?? ''} suggestions={suggestionsFor(k, saved)} onChange={(v) => setLabel(k, v)}
              onSaveSuggestion={k in SUGGESTIONS ? (t) => saveSuggestion(k, t) : undefined} />
          ))}
        </Stack>
      </Group>

      <Group title="Look" hint="How the room is drawn by default. An update can differ.">
        <Flex gap={3} wrap="wrap">
          {LOOK.map((l) => (
            <Stack key={l.key} gap={2} style={{minWidth: 170}}>
              <Text size={1} weight="medium">{l.name}</Text>
              <Select aria-label={l.name} value={String(deck[l.key])} onChange={(e) => patchRoom({deck_json: JSON.stringify({...deck, [l.key]: l.key === 'media' ? Number(e.currentTarget.value) : e.currentTarget.value})})}>
                {l.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </Select>
            </Stack>
          ))}
        </Flex>
      </Group>
    </Stack>
  )
}

