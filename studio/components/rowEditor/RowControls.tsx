import {Button, Flex, Text} from '@sanity/ui'
import {SLOT_SHAPES, SLOT_SHORT, slotRatio} from '../../lib/rowShapes'

/*
  The row's three settings as one-tap choices (Studio stage 2). Same values
  as the fields they replace - rowLayout, cellShape, panel - so nothing about
  stored content changes. Selected state is the house 1px edge, drawn by
  components/StudioLook.tsx from aria-pressed.
*/
type Props = {
  rowLayout?: string
  cellShape?: string
  panel?: string
  readOnly?: boolean
  onSet: (field: 'rowLayout' | 'cellShape' | 'panel', value: string) => void
}

const LAYOUTS = [
  {value: 'shape', label: 'By shape'},
  {value: 'fit', label: 'Equal · whole'},
  {value: 'fill', label: 'Equal · cropped'},
]
const PANELS = [
  {value: 'none', label: 'None'},
  {value: 'light', label: 'Light'},
  {value: 'dark', label: 'Dark'},
]

function ShapeIcon({value}: {value: string}) {
  const r = slotRatio(value)
  if (!r) return null
  const h = 11
  const w = Math.max(5, Math.min(18, Math.round(h * r)))
  return <span aria-hidden style={{display: 'inline-block', width: w, height: h, border: '1.5px solid currentColor', marginRight: 6, verticalAlign: '-1px'}} />
}

function Row({label, children, className}: {label: string; children: React.ReactNode; className?: string}) {
  return (
    <Flex gap={2} align="center" wrap="wrap">
      <div className="row-ctrl-label" style={{width: 56, flex: 'none'}}>
        <Text size={1} muted>
          {label}
        </Text>
      </div>
      <Flex gap={1} wrap="wrap" className={className} style={{flex: 1, minWidth: 0}}>
        {children}
      </Flex>
    </Flex>
  )
}

export function RowControls({rowLayout, cellShape, panel, readOnly, onSet}: Props) {
  const layout = rowLayout || 'shape'
  const equal = layout !== 'shape'
  const shape = cellShape || 'auto'
  const ground = panel || 'none'
  const chip = (selected: boolean, onClick: () => void, children: React.ReactNode, disabled = false, key?: string) => (
    <Button
      key={key}
      mode="ghost"
      fontSize={1}
      padding={2}
      aria-pressed={selected}
      disabled={readOnly || disabled}
      onClick={onClick}
      style={selected ? {fontWeight: 600} : undefined}
    >
      {children}
    </Button>
  )
  return (
    <Flex direction="column" gap={2}>
      <Row label="Layout">
        {LAYOUTS.map((l) => chip(layout === l.value, () => onSet('rowLayout', l.value), l.label, false, l.value))}
      </Row>
      <Row label="Slot" className="row-slot-chips">
        {SLOT_SHAPES.map((s) =>
          chip(
            shape === s.value,
            () => onSet('cellShape', s.value),
            <>
              <ShapeIcon value={s.value} />
              {SLOT_SHORT[s.value] ?? s.value}
            </>,
            !equal,
            s.value,
          ),
        )}
      </Row>
      <Row label="Panel">
        {PANELS.map((p) => chip(ground === p.value, () => onSet('panel', p.value), p.label, false, p.value))}
      </Row>
    </Flex>
  )
}
