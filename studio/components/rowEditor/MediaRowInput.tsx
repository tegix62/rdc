import {Button, Card, Flex, Stack} from '@sanity/ui'
import {useCallback, useState} from 'react'
import {insert, set, setIfMissing, useClient, useFormCallbacks, type ObjectInputProps} from 'sanity'
import {moveByKey, moveStep} from '../../lib/rowOrder'
import {RowControls} from './RowControls'
import {RowMiniature} from './RowMiniature'

/*
  A MEDIA ROW, EDITED AS A ROW (Studio stage 2; design in
  docs/superpowers/specs/2026-12-01-studio-overhaul-design.md).

  On top, the row drawn at its real proportions; under it, the layout, slot
  and panel as one-tap choices; then add buttons. Tapping an item opens it in
  Sanity's own editor (full screen on a phone), so every image, video and
  text field keeps working exactly as it does everywhere else.

  The three settings' own fields are left out of the form below (the chips
  replace them, writing the same values). Everything else - the heading, the
  label, and Sanity's own item list with remove and duplicate - still renders
  underneath as a fallback.
*/
const REPLACED = new Set(['rowLayout', 'cellShape', 'panel'])
const newKey = () => Math.random().toString(36).slice(2, 12)

export function MediaRowInput(props: ObjectInputProps) {
  const {onChange, path, readOnly} = props
  const value = (props.value ?? {}) as any
  const items: any[] = value.items ?? []
  const {onPathOpen} = useFormCallbacks()
  const {projectId, dataset} = useClient({apiVersion: '2024-01-01'}).config()
  const [selected, setSelected] = useState<string | null>(null)

  const open = useCallback((key: string) => onPathOpen([...path, 'items', {_key: key}]), [onPathOpen, path])
  // Reorders are computed by key from the value as it is now, then written whole.
  const writeItems = (next: any[]) => onChange(set(next, ['items']))
  const add = (type: 'mediaImage' | 'mediaVideo' | 'mediaTextItem') => {
    const _key = newKey()
    onChange([setIfMissing([], ['items']), insert([{_type: type, _key}], 'after', ['items', -1])])
    setSelected(_key)
    open(_key)
  }
  const sel = items.find((i) => i._key === selected)
  const selIndex = items.findIndex((i) => i._key === selected)

  const members = props.members.filter((m: any) => !(m.kind === 'field' && REPLACED.has(m.name)))

  return (
    <Stack gap={3}>
      <Card padding={2} border>
        <Stack gap={3}>
          <RowMiniature
            items={items}
            rowLayout={value.rowLayout}
            cellShape={value.cellShape}
            panel={value.panel}
            projectId={projectId ?? ''}
            dataset={dataset ?? ''}
            selected={selected}
            onSelect={setSelected}
            onOpen={open}
            onMove={(key, to) => writeItems(moveByKey(items, key, to))}
            onStep={(key, d) => writeItems(moveStep(items, key, d))}
          />
          <Flex gap={1} wrap="wrap" align="center">
            {!readOnly && (
              <>
                <Button mode="ghost" fontSize={1} padding={2} text="+ Image" onClick={() => add('mediaImage')} />
                <Button mode="ghost" fontSize={1} padding={2} text="+ Video" onClick={() => add('mediaVideo')} />
                <Button mode="ghost" fontSize={1} padding={2} text="+ Text" onClick={() => add('mediaTextItem')} />
              </>
            )}
            {sel && !readOnly && (
              <Flex gap={1} style={{marginLeft: 'auto'}}>
                <Button mode="ghost" fontSize={1} padding={2} text="←" aria-label="Move left" disabled={selIndex <= 0} onClick={() => writeItems(moveStep(items, sel._key, -1))} />
                <Button mode="ghost" fontSize={1} padding={2} text="→" aria-label="Move right" disabled={selIndex >= items.length - 1} onClick={() => writeItems(moveStep(items, sel._key, 1))} />
                <Button mode="ghost" fontSize={1} padding={2} text="Edit" onClick={() => open(sel._key)} />
              </Flex>
            )}
          </Flex>
          <RowControls
            rowLayout={value.rowLayout}
            cellShape={value.cellShape}
            panel={value.panel}
            readOnly={readOnly}
            onSet={(field, v) => onChange(set(v, [field]))}
          />
        </Stack>
      </Card>
      {props.renderDefault({...props, members})}
    </Stack>
  )
}
