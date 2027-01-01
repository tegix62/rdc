/* Setups: start an update over from the room's usual order or a saved one, keep this order, or make it the room's. */
import {Flex, Select, Text} from '@sanity/ui'
import {defaultOrder, parseBlocks, type BlockSpec} from '../../../../src/lib/rooms/deck/blocks'
import {layoutOf} from '../../../../src/lib/rooms/deck/steer'
import {RButton} from '../../button'
import type {Env} from './types'
import type {Update} from './useUpdate'
import {COLOR} from '../../look'

export function Setups({env, u, blocks}: {env: Env; u: Update & {full: NonNullable<Update['full']>; upd: NonNullable<Update['upd']>; d: NonNullable<Update['d']>}; blocks: BlockSpec[]}) {
  const {api, sure, ask, onFail} = env
  const {full, setFull, upd, d, tpl, setups, setSetups, commit, roomUrl} = u
  const startFrom = async (id: string) => {
    const setup = id === 'room' ? undefined : setups.find((s) => s.id === id)
    const list = id === 'room' ? parseBlocks(full.room.order_json) ?? defaultOrder(full.room.status === 'closed' ? 'closed' : 'active') : setup?.blocks
    if (!list) return
    // hand pages name blocks by id, so the old ones cannot follow a new order; the setup's come in their place
    const {hand: _old, ...rest} = layoutOf({number: upd.number, layout: d.layout})
    await commit({blocks: list.map((b) => ({...b})), layout: setup?.hand ? {...rest, hand: setup.hand} : d.layout?.hand ? rest : d.layout})
  }
  const saveAsSetup = async () => {
    if (!tpl) return
    const name = (await ask('Name this setup'))?.trim()
    if (!name) return
    try {
      const id = `s${Date.now().toString(36)}`
      setSetups(await api(`/templates/${encodeURIComponent(tpl)}/setups`, {method: 'PUT', json: {setups: [...setups, {id, name, blocks, ...(d.layout?.hand ? {hand: d.layout.hand} : {})}]}}))
    } catch (e) { onFail(e) }
  }
  const makeRoomOrder = async () => {
    if (!(await sure('Start every new update in this room with this order of blocks?', 'Use for future updates'))) return
    try {
      await api(roomUrl, {method: 'PATCH', json: {order_json: JSON.stringify(blocks)}})
      setFull({...full, room: {...full.room, order_json: JSON.stringify(blocks)}})
    } catch (e) { onFail(e) }
  }

  return (
    <details data-setups style={{borderTop: `1px solid ${COLOR.ink}`, paddingTop: 10}}>
      <summary data-plain style={{cursor: 'pointer', listStyle: 'none'}}><Text as="span" size={1} style={{display: 'inline'}}><b style={{fontWeight: 600}}>Setups</b> <span>start over, or keep this order for later</span></Text></summary>
      <Flex gap={2} wrap="wrap" align="center" marginTop={3}>
        <Select fontSize={1} padding={2} aria-label="Start from" value="" onChange={(e) => e.currentTarget.value && startFrom(e.currentTarget.value)} style={{maxWidth: 240}}>
          <option value="">Start over from</option>
          <option value="room">The room’s usual order</option>
          {setups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
        <RButton small disabled={!tpl} onClick={saveAsSetup}>Save as setup</RButton>
        <RButton small onClick={makeRoomOrder}>Use this layout for future updates</RButton>
      </Flex>
    </details>
  )
}
