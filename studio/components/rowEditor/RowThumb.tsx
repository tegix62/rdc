import {Box, Flex, Stack, Text} from '@sanity/ui'
import type {PreviewProps} from 'sanity'
import {useClient} from 'sanity'
import {TEXT_ITEM, textItemAspect} from '../../../src/lib/rowText'
import {slotRatio} from '../../lib/rowShapes'
import {itemAspect} from './media'
import {Cell} from './RowMiniature'

/*
  A ROW AS A SMALL PICTURE OF ITSELF, for the page builder's list (Studio
  stage 2). The list stays a list - it is how the page's order reads - but
  each line shows the row's pictures at their proportions, 44px tall, rather
  than "Media Row · 3 items". Nothing here is interactive; tapping the line
  opens the row as before. Same sizing rules as the row editor and the site.
*/
const H = 44
const PANEL_BG: Record<string, string> = {light: '#e9e6df', dark: '#1c1d22'}

type ThumbProps = {
  items?: any[]
  rowLayout?: string
  cellShape?: string
  panel?: string
  projectId: string
  dataset: string
}

export function RowThumb({items = [], rowLayout, cellShape, panel, projectId, dataset}: ThumbProps) {
  if (items.length === 0) return <span style={{fontSize: 11, opacity: 0.7}}>Empty row</span>
  const equal = Boolean(rowLayout) && rowLayout !== 'shape'
  const known = items.map(itemAspect).filter((r): r is number => r !== null)
  const slot = slotRatio(cellShape) ?? (known.length ? Math.max(...known) : 1)
  const textAr = textItemAspect(known)
  const bg = panel ? PANEL_BG[panel] : undefined
  return (
    <span style={{display: 'inline-flex', gap: 3, padding: bg ? 3 : 0, background: bg, maxWidth: '100%', overflow: 'hidden'}}>
      {items.map((item) => {
        const ar = equal ? slot : item?._type === TEXT_ITEM ? textAr : itemAspect(item) ?? 1
        return (
          <span
            key={item._key}
            style={{
              display: 'block',
              flex: 'none',
              height: H,
              width: Math.round(H * ar * 10) / 10,
              overflow: 'hidden',
              background: 'var(--card-muted-bg-color, rgba(127,127,127,.12))',
            }}
          >
            <Cell item={item} projectId={projectId} dataset={dataset} fit={rowLayout === 'fill' ? 'cover' : 'contain'} />
          </span>
        )
      })}
    </span>
  )
}

/* The list line: the picture, then the row's name and count. */
export function RowPreview(props: PreviewProps & Record<string, any>) {
  const {projectId, dataset} = useClient({apiVersion: '2024-01-01'}).config()
  return (
    <Flex align="center" gap={3} padding={1} style={{minWidth: 0}}>
      <Box style={{flex: 'none', maxWidth: '60%'}}>
        <RowThumb items={props.items} rowLayout={props.rowLayout} cellShape={props.cellShape} panel={props.panel} projectId={projectId ?? ''} dataset={dataset ?? ''} />
      </Box>
      <Stack gap={2} style={{minWidth: 0}}>
        <Text size={1} weight="medium" textOverflow="ellipsis">
          {typeof props.title === 'string' ? props.title : 'Media row'}
        </Text>
        {typeof props.subtitle === 'string' && (
          <Text size={1} muted textOverflow="ellipsis">
            {props.subtitle}
          </Text>
        )}
      </Stack>
    </Flex>
  )
}
