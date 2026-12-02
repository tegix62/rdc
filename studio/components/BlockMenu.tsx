import {Flex} from '@sanity/ui'
import {useEffect, useState} from 'react'
import {ArrayOfObjectsFunctions, type ArrayOfObjectsInputProps, type ArrayInputFunctionsProps} from 'sanity'
import {splitBlockTypes} from '../lib/blockMenu'

/*
  THE PAGE BUILDER'S ADD BUTTON, NARROWED (Studio stage 1, lib/blockMenu.ts).

  Sanity's own insert menu always lists every block type under "All", so
  hiding blocks means handing its add button a schema type whose `of` holds
  only the addable ones. The field's real `of` is untouched.

  The specialty blocks sit behind a small "Rarely used" chooser beside it - a
  native <select>, because the pop-up menu it replaced opened below the
  bottom of a phone's screen and so seemed to do nothing (Chris, on mobile).
  A phone shows a native select as its own picker, which always fits.
*/
function Functions(props: ArrayInputFunctionsProps<any, any>) {
  const {schemaType, onItemAppend, onValueCreate, readOnly} = props
  const {addable, rare} = splitBlockTypes(schemaType.of as Array<{name: string; title?: string}>)
  return (
    <Flex gap={2} align="flex-start" wrap="wrap">
      <div style={{flex: 1, minWidth: 0}}>
        <ArrayOfObjectsFunctions {...props} schemaType={{...schemaType, of: addable} as any} />
      </div>
      {rare.length > 0 && !readOnly && (
        <select
          aria-label="Add a rarely used block"
          value=""
          onChange={(e) => {
            const type = rare.find((t) => t.name === e.currentTarget.value)
            if (type) onItemAppend(onValueCreate(type as any))
          }}
          style={{
            font: 'inherit',
            fontSize: 13,
            minHeight: 40,
            padding: '0 10px',
            border: '1px solid var(--card-border-color)',
            borderRadius: 0,
            background: 'var(--card-bg-color)',
            color: 'var(--card-fg-color)',
          }}
        >
          <option value="" disabled>
            Rarely used ▾
          </option>
          {rare.map((type) => (
            <option key={type.name} value={type.name}>
              {type.title ?? type.name}
            </option>
          ))}
        </select>
      )}
    </Flex>
  )
}

/*
  On a touch screen the page builder uses Sanity's grid layout, shown as one
  column (StudioLook.tsx, .page-builder-input), so it still reads top to
  bottom like a list. Sanity's list layout only draws the rows it judges to
  be on screen, and on a phone it judged wrong: Chris saw two blocks of a
  longer page. The grid layout draws every block. Desktops keep the list.
*/
const isTouch = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

export function BlockMenuInput(props: ArrayOfObjectsInputProps) {
  const [touch, setTouch] = useState(isTouch)
  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)')
    if (!mq) return
    const on = () => setTouch(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  const schemaType = touch ? ({...props.schemaType, options: {...props.schemaType.options, layout: 'grid'}} as any) : props.schemaType
  return <div className="page-builder-input">{props.renderDefault({...props, schemaType, arrayFunctions: Functions})}</div>
}
