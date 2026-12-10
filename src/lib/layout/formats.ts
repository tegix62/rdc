/*
  The shapes a screen-fit page is drawn in, named by aspect ratio. Both are 62 units wide; 3:2 (laptops, tablets, a
  window that is not full screen) has taller module rows, so it holds more of the same pieces. The room deck stores
  them as 'wide' and 'standard' (published rooms carry those names); these are the names people see.
*/
export type ScreenFormat = '16:9' | '3:2'
export const FRAME_W = 62
export const SCREEN_FORMATS: Record<ScreenFormat, {rh: number; frameH: number; label: string}> = {
  '16:9': {rh: 8, frameH: 35, label: '16:9'},
  '3:2': {rh: 10, frameH: 41, label: '3:2'},
}
export const toDeckFormat = (f: ScreenFormat): 'wide' | 'standard' => (f === '3:2' ? 'standard' : 'wide')
export const fromDeckFormat = (f: 'wide' | 'standard'): ScreenFormat => (f === 'standard' ? '3:2' : '16:9')
