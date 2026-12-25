import type {ToolMenuProps} from 'sanity'
import {arrangeTools} from '../lib/navTools'

/* The top bar: the tools in their order, under their names (lib/navTools.ts decides). */
export function NavToolMenu(props: ToolMenuProps) {
  return props.renderDefault({...props, tools: arrangeTools(props.tools)})
}
