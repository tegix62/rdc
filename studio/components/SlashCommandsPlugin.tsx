import {BehaviorPlugin} from '@portabletext/editor/plugins'
import type {PortableTextPluginsProps} from 'sanity'
import type {Behavior} from '@portabletext/editor/behaviors'
import {createSlashCommandBehavior} from './slashCommands'

let behaviors: Behavior[] | undefined

/*
  Adds the slash commands to a Portable Text field. renderDefault keeps
  Studio's own plugins - the markdown shortcuts among them, so "# " still
  makes a heading and "- " still starts a list.
*/
export function SlashCommandsPlugin(props: PortableTextPluginsProps) {
  // Built on first render and kept, so the editor sees one stable array.
  behaviors ??= [createSlashCommandBehavior()]
  return (
    <>
      {props.renderDefault(props)}
      <BehaviorPlugin behaviors={behaviors} />
    </>
  )
}
