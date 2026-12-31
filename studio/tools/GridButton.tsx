/* A grid to choose: its picture, and its name under it. One button for Pages' bar on a phone and Rooms' layout bar. */
import type {ButtonHTMLAttributes} from 'react'
import {RButton} from './button'
import {Icon, type IconName} from './icons'

export function GridButton({grid, on, onPress, style, ...rest}: {grid: IconName; on: boolean; onPress: () => void} & ButtonHTMLAttributes<HTMLButtonElement> & {[k: `data-${string}`]: string | undefined}) {
  return (
    <RButton aria-pressed={rest.role === 'radio' ? undefined : on} aria-checked={rest.role === 'radio' ? on : undefined} onClick={onPress} {...rest} style={{flex: '1 1 0', minWidth: 0, maxWidth: 72, height: 52, padding: '0 0 3px', flexDirection: 'column', gap: 2, fontSize: 13, ...style}}>
      <Icon name={grid} size={grid === 'free' ? 29 : undefined} />{grid[0].toUpperCase() + grid.slice(1)}
    </RButton>
  )
}
