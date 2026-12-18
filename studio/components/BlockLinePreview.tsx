import {Box, Stack, Text} from '@sanity/ui'
import type {PreviewProps} from 'sanity'

/*
  A PAGE BUILDER LINE FOR BLOCKS WITH NO PICTURE (Text, Stat Callout, ...).

  On a touch screen the page builder uses Sanity's grid layout (BlockMenu.tsx),
  and a grid tile reserves a square media area. A block with no picture left
  that square empty, so a Text block was a tall tile among slim Media Row
  lines. Same fix as RowPreview: draw the line ourselves, title and subtitle
  only, so every block in the order is one line tall.
*/
export function BlockLinePreview(props: PreviewProps) {
  return (
    <Box padding={2} style={{minWidth: 0}}>
      <Stack gap={2}>
        <Text size={1} weight="medium" textOverflow="ellipsis">
          {typeof props.title === 'string' ? props.title : 'Block'}
        </Text>
        {typeof props.subtitle === 'string' && (
          <Text size={1} muted textOverflow="ellipsis">
            {props.subtitle}
          </Text>
        )}
      </Stack>
    </Box>
  )
}
