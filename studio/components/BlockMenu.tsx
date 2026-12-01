import {Button, Flex, Text} from '@sanity/ui'
import {Menu, MenuButton, MenuItem} from '@sanity/ui/menu'
import {useId} from 'react'
import {ArrayOfObjectsFunctions, type ArrayOfObjectsInputProps, type ArrayInputFunctionsProps} from 'sanity'
import {blockPreviewUrl, splitBlockTypes} from '../lib/blockMenu'

/*
  THE PAGE BUILDER'S ADD BUTTON, NARROWED (Studio stage 1, lib/blockMenu.ts).

  Sanity's own insert menu always lists every block type under "All", so
  hiding blocks means handing its add button a schema type whose `of` holds
  only the addable ones. The field's real `of` is untouched, which is what
  keeps retired blocks rendering where pages already use them.

  The specialty blocks sit behind a small "Rarely used" menu beside it.
*/
function Functions(props: ArrayInputFunctionsProps<any, any>) {
  const {schemaType, onItemAppend, onValueCreate, readOnly} = props
  const {addable, rare} = splitBlockTypes(schemaType.of as Array<{name: string; title?: string}>)
  const menuId = useId()
  return (
    <Flex gap={2} align="flex-start" wrap="wrap">
      <div style={{flex: 1, minWidth: 0}}>
        <ArrayOfObjectsFunctions {...props} schemaType={{...schemaType, of: addable} as any} />
      </div>
      {rare.length > 0 && !readOnly && (
        <MenuButton
          id={menuId}
          button={<Button text="Rarely used ▾" mode="ghost" fontSize={1} padding={3} />}
          menu={
            <Menu>
              {rare.map((type) => (
                <MenuItem key={type.name} onClick={() => onItemAppend(onValueCreate(type as any))}>
                  <Flex gap={3} align="center">
                    {blockPreviewUrl(type.name) && <img src={blockPreviewUrl(type.name)} alt="" width={64} height={40} />}
                    <Text size={1}>{type.title ?? type.name}</Text>
                  </Flex>
                </MenuItem>
              ))}
            </Menu>
          }
          popover={{portal: true, placement: 'bottom-end'}}
        />
      )}
    </Flex>
  )
}

export function BlockMenuInput(props: ArrayOfObjectsInputProps) {
  return props.renderDefault({...props, arrayFunctions: Functions})
}
