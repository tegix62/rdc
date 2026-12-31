import {useEffect, useState} from 'react'
import {ArrayOfObjectsFunctions, type ArrayOfObjectsInputProps, type ArrayInputFunctionsProps} from 'sanity'
import {addableTypes} from '../lib/blockMenu'

/*
  THE PAGE BUILDER'S ADD BUTTON, NARROWED (Studio stage 1, lib/blockMenu.ts).

  Sanity's own insert menu always lists every block type under "All", so
  hiding blocks means handing its add button a schema type whose `of` holds
  only the addable ones. The field's real `of` is untouched.
*/
function Functions(props: ArrayInputFunctionsProps<any, any>) {
  const {schemaType} = props
  return <ArrayOfObjectsFunctions {...props} schemaType={{...schemaType, of: addableTypes(schemaType.of as Array<{name: string}>)} as any} />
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
