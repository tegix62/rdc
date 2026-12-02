import {Button, Card, Flex, Stack} from '@sanity/ui'
import {useCallback, useState} from 'react'
import {insert, set, setIfMissing, unset, useClient, useFormCallbacks, type ObjectInputProps} from 'sanity'
import {MAX_ROW_ITEMS, ROW_SETTINGS_REPLACED, moveByKey, moveStep} from '../../lib/rowOrder'
import {RowControls} from './RowControls'
import {RowMiniature} from './RowMiniature'

/*
  A MEDIA ROW, EDITED AS A ROW (Studio stage 2; design in
  docs/superpowers/specs/2026-12-01-studio-overhaul-design.md).

  On top, the row drawn at its real proportions; under it, the layout, slot
  and panel as one-tap choices; then add buttons. Tapping an item opens it in
  Sanity's own editor (full screen on a phone), so every image, video and
  text field keeps working exactly as it does everywhere else.

  The three settings are left out of the form below (the chips write the same
  values). The items list stays in it but out of sight (HiddenItemsField):
  the drawing replaces it on screen, while Sanity still uses it to open each
  item's editor. The heading and the label render underneath.
*/
const newKey = () => Math.random().toString(36).slice(2, 12)

export function MediaRowInput(props: ObjectInputProps) {
  const {onChange, path, readOnly} = props
  const value = (props.value ?? {}) as any
  const items: any[] = value.items ?? []
  const {onPathOpen, onPathFocus} = useFormCallbacks()
  const {projectId, dataset} = useClient({apiVersion: '2024-01-01'}).config()
  const [selected, setSelected] = useState<string | null>(null)

  /*
    Focus, then open. The items list is hidden (HiddenItemsField) and only
    draws the items in view, but it always draws the focused one - so focusing
    the item first is what guarantees its editor appears.
  */
  const open = useCallback(
    (key: string) => {
      const itemPath = [...path, 'items', {_key: key}]
      onPathFocus(itemPath)
      onPathOpen(itemPath)
    },
    [onPathOpen, onPathFocus, path],
  )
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

  const members = props.members.filter((m: any) => !(m.kind === 'field' && ROW_SETTINGS_REPLACED.has(m.name)))
  const full = items.length >= MAX_ROW_ITEMS

  return (
    <Stack gap={3}>
      <Card padding={2} border className="row-editor-card">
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
                <Button mode="ghost" fontSize={1} padding={2} text="+ Image" disabled={full} onClick={() => add('mediaImage')} />
                <Button mode="ghost" fontSize={1} padding={2} text="+ Video" disabled={full} onClick={() => add('mediaVideo')} />
                <Button mode="ghost" fontSize={1} padding={2} text="+ Text" disabled={full} onClick={() => add('mediaTextItem')} />
              </>
            )}
            {full && !readOnly && (
              <span style={{fontSize: 12, opacity: 0.7}}>Four is the most a row takes.</span>
            )}
            {sel && !readOnly && (
              <Flex gap={1} style={{marginLeft: 'auto'}}>
                <Button mode="ghost" fontSize={1} padding={2} text="←" aria-label="Move left" disabled={selIndex <= 0} onClick={() => writeItems(moveStep(items, sel._key, -1))} />
                <Button mode="ghost" fontSize={1} padding={2} text="→" aria-label="Move right" disabled={selIndex >= items.length - 1} onClick={() => writeItems(moveStep(items, sel._key, 1))} />
                <Button mode="ghost" fontSize={1} padding={2} text="Edit" onClick={() => open(sel._key)} />
                <Button
                  mode="ghost"
                  tone="critical"
                  fontSize={1}
                  padding={2}
                  text="Remove"
                  onClick={() => {
                    onChange(unset(['items', {_key: sel._key}]))
                    setSelected(null)
                  }}
                />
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
