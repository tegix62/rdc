import type {FieldProps} from 'sanity'

/*
  The media row's own items list, kept in the form but not shown. The row
  editor draws the items (MediaRowInput); this list is still what Sanity opens
  an item's editor from - its dialog is drawn in a portal, so it appears even
  though the list does not. Removing the field instead made items impossible
  to open.
*/
export function HiddenItemsField(props: FieldProps) {
  return <div style={{display: 'none'}}>{props.renderDefault(props)}</div>
}
