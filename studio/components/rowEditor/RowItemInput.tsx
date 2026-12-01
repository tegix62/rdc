import {Button, Card, Flex, Stack} from '@sanity/ui'
import {useFormCallbacks, type ObjectInputProps} from 'sanity'
import {rowPathOf} from '../../lib/rowOrder'

/*
  A BACK TO ROW BUTTON on every row item (Studio stage 2). Chris: opening an
  image or video in a media row had "no easy quick click back out". The
  dialog's own close is a small X in a corner; this is a full-width bar at the
  top of the item that returns to the row. Esc still works too.
*/
export function RowItemInput(props: ObjectInputProps) {
  const {onPathOpen} = useFormCallbacks()
  const back = rowPathOf(props.path as any)
  return (
    <Stack gap={4}>
      {back && (
        <Card borderBottom paddingBottom={3}>
          <Flex>
            <Button mode="ghost" fontSize={1} padding={3} text="← Back to row" onClick={() => onPathOpen(back as any)} />
          </Flex>
        </Card>
      )}
      {props.renderDefault(props)}
    </Stack>
  )
}
