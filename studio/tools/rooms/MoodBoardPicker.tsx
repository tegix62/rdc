/*
  An update's mood board, picked apart: everything there is to choose from
  (the room's Are.na pieces and pictures dropped here) in one pool; a click
  picks or unpicks; the picks, in order, are what the client sees. Up to three
  can be shown large. Each update starts from the last one's picks.
*/
import {useState} from 'react'
import {pictureLabel} from '../../../src/lib/rooms/numbers'
import {Box, Flex, Stack, Text} from '@sanity/ui'
import type {Env} from './Composer'
import {DropZone, Thumb} from './SketchDrop'
import {Typed} from './BlockWording'
import {COLOR, FONT} from '../look'
import {RButton} from '../button'
import {Icon} from '../icons'

export type Pick = {a?: number; i?: number; big?: true}
type Piece = {key: string; label: string; path: string; title: string}

const keyOf = (p: Pick) => (p.a != null ? `a${p.a}` : `i${p.i}`)
const MAX_BIG = 3

/** Pieces of the pool shown at a time. */
const PAGE = 24

export function MoodBoardPicker({env, roomId, phaseId, channel, arena, images, picks, onPicks, onChannel, onRefresh, onChanged}: {
  env: Env; roomId: number; phaseId: number; channel: string
  arena: {number: number; title: string | null; retired?: number}[]
  images: {number: number; caption: string | null}[]
  picks: Pick[]
  /** handed a change, not a new list: it is made to the picks as they are when it lands (an upload finishing, a quick second tap) */
  onPicks: (change: (cur: Pick[]) => Pick[]) => Promise<unknown>
  onChannel: (url: string) => Promise<unknown>
  onRefresh: () => Promise<unknown>
  onChanged: () => Promise<unknown>
}) {
  const [msg, setMsg] = useState('')
  const [dragging, setDragging] = useState<string | null>(null)
  /** how many of the pool are on show: a channel can hold hundreds, and each one is a picture to fetch */
  const [shown, setShown] = useState(PAGE)
  const [last, setLast] = useState<string | null>(null)
  // the newest first: what was just added to the channel is what you are most likely to want
  const pool: Piece[] = [
    ...images.slice().reverse().map((im) => ({key: `i${im.number}`, label: pictureLabel(im.number), path: `/files/${im.number}`, title: im.caption || `Picture ${pictureLabel(im.number)}`})),
    ...arena.filter((b) => !b.retired).slice().reverse().map((b) => ({key: `a${b.number}`, label: `M${b.number}`, path: `/arena/${b.number}`, title: b.title || `Are.na piece M${b.number}`})),
  ]
  const byKey = new Map(pool.map((p) => [p.key, p]))
  const order = picks.map(keyOf)
  const spec = (key: string): Pick => (key[0] === 'a' ? {a: Number(key.slice(1))} : {i: Number(key.slice(1))})
  const without = (cur: Pick[], keys: string[]) => keys.filter((k) => !cur.some((p) => keyOf(p) === k)).map(spec)
  const add = (keys: string[]) => onPicks((cur) => [...cur, ...without(cur, keys)])
  const toggle = (key: string) => {
    setMsg('')
    if (order.includes(key)) return onPicks((cur) => cur.filter((p) => keyOf(p) !== key))
    return add([key])
  }
  /** click picks or takes off one; shift-click takes everything between the last click and this one */
  const click = (key: string, shift: boolean) => {
    const from = last && shift ? pool.findIndex((p) => p.key === last) : -1
    setLast(key)
    if (from < 0) return toggle(key)
    const to = pool.findIndex((p) => p.key === key)
    const span = pool.slice(Math.min(from, to), Math.max(from, to) + 1).map((p) => p.key).filter((k) => !order.includes(k))
    setMsg('')
    return span.length ? add(span) : undefined
  }
  const newest = (n: number) => {
    const next = pool.filter((p) => p.key[0] === 'a' && !order.includes(p.key)).slice(0, n).reverse().map((p) => p.key)
    setMsg('')
    return next.length ? add(next) : undefined
  }
  const large = (key: string) => {
    const big = !picks.find((x) => keyOf(x) === key)!.big
    if (big && picks.filter((x) => x.big).length >= MAX_BIG) return setMsg('Three at most can be shown large. Turn one off first.')
    setMsg('')
    return onPicks((cur) => cur.map((x) => (keyOf(x) !== key ? x : big ? {...x, big: true as const} : {...(x.a != null ? {a: x.a} : {i: x.i})})))
  }
  const drop = (overKey: string) => {
    if (!dragging || dragging === overKey) return
    const moved = dragging
    const after = order.indexOf(moved) < order.indexOf(overKey)
    onPicks((cur) => {
      const p = cur.find((x) => keyOf(x) === moved)
      const next = cur.filter((x) => x !== p)
      const at = next.findIndex((x) => keyOf(x) === overKey)
      if (!p || at < 0) return cur
      next.splice(at + (after ? 1 : 0), 0, p)
      return next
    })
  }

  return (
    <Stack gap={3}>
      <Flex gap={2} align="flex-end">
        <Box flex={1}><Typed label="Are.na channel link" value={channel} onCommit={(v) => onChannel(v.trim())} /></Box>
        <RButton small disabled={!channel} onClick={onRefresh}>Refresh from Are.na</RButton>
      </Flex>
      <DropZone env={env} roomId={roomId} phaseId={phaseId} kind="image" accept="image/*" attr={{'data-board-drop': ''}}
        button="Add pictures" idle="Drop pictures for this update’s mood board, or click to choose. They go on the board as you drop them."
        onDone={async (added) => {
          // whatever is dropped during an update is meant for it: pick it now, the × on a picked piece takes it off
          if (added.length) await add(added.map((a) => `i${a.number}`))
          await onChanged()
        }} />

      <Stack gap={2} data-picked>
        <Text size={1} weight="medium">{picks.length ? `On the mood board, in this order (${picks.length})` : 'Nothing picked yet. Click pieces below to put them on the mood board.'}</Text>
        {msg && <Text size={1} style={{color: COLOR.alert}}>{msg}</Text>}
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 6}}>
          {picks.map((p) => {
            const k = keyOf(p)
            const piece = byKey.get(k)
            return (
              <div key={k} data-pick={k} draggable onDragStart={() => setDragging(k)} onDragEnd={() => setDragging(null)}
                onDragOver={(e) => { if (dragging) e.preventDefault() }} onDrop={(e) => { e.preventDefault(); drop(k); setDragging(null) }}
                style={{border: p.big ? '3px solid #002885' : '1px solid #1a1a1a', cursor: 'grab', background: '#fff'}} title={piece?.title}>
                {piece ? <Thumb env={env} path={piece.path} label={piece.title} /> : <div style={{aspectRatio: '1', background: COLOR.gray}} />}
                <Flex align="center" paddingLeft={1}>
                  <Text size={0} weight="semibold">{piece?.label ?? '?'}</Text>
                  <Box flex={1} />
                  <RButton small variant="quiet" data-unpick aria-label={`Take ${piece?.label ?? 'this'} off the board`} onClick={() => toggle(k)}><Icon name="close" size={18} /></RButton>
                  <RButton small variant="quiet" data-large aria-label="Show large" title="Show large" aria-pressed={!!p.big} onClick={() => large(k)}><Icon name="zoomIn" size={18} /></RButton>
                </Flex>
              </div>
            )
          })}
        </div>
      </Stack>

      <Stack gap={2}>
        <Flex gap={2} align="center" wrap="wrap">
          <Text size={1} weight="medium">To choose from{pool.length ? ` (${pool.length})` : ''}</Text>
          <Box flex={1} />
          {pool.some((p) => p.key[0] === 'a' && !order.includes(p.key)) && <RButton small data-newest title="Puts the 12 newest Are.na pieces you haven’t picked on the board" onClick={() => newest(12)}>Pick the newest 12</RButton>}
        </Flex>
        {pool.length > 1 && <Text size={0} muted>Click to pick. Shift-click picks everything from your last click to this one.</Text>}
        {pool.length === 0 && <Text size={1} muted>{channel ? 'Nothing read from Are.na yet: Refresh, or drop pictures above.' : 'Paste an Are.na channel link, or drop pictures above.'}</Text>}
        <div data-pool style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))', gap: 4}}>
          {pool.slice(0, shown).map((p) => {
            const at = order.indexOf(p.key)
            return (
              <button key={p.key} type="button" data-piece-key={p.key} aria-pressed={at >= 0} title={`${p.title}${at >= 0 ? ' (picked: click to take off)' : ' (click to pick)'}`} onClick={(e) => click(p.key, e.shiftKey)}
                style={{position: 'relative', padding: 0, border: at >= 0 ? '3px solid ' + COLOR.navy : '1px solid ' + COLOR.ink, background: '#fff', cursor: 'pointer'}}>
                <Thumb env={env} path={p.path} label={p.title} />
                <span style={{position: 'absolute', left: 0, top: 0, font: `600 11px/16px ${FONT.head}`, background: at >= 0 ? COLOR.navy : COLOR.white, color: at >= 0 ? '#fff' : '#1a1a1a', padding: '0 3px'}}>
                  {at >= 0 ? `${at + 1}, ${p.label}` : p.label}
                </span>
              </button>
            )
          })}
        </div>
        {pool.length > shown && <Flex><RButton small data-more onClick={() => setShown(shown + PAGE)}>{`Show ${Math.min(PAGE, pool.length - shown)} more (${pool.length - shown} left)`}</RButton></Flex>}
      </Stack>
    </Stack>
  )
}
