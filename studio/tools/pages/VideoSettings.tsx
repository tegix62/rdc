/*
  PAGES: a picked video's settings in the bar, one click each, no menu inside a menu. The words are the field titles in
  Structure (schemaTypes/videoFields.ts), shortened. The address (url, file) stays in Structure: Edit opens it there.
  Each click is one change to that item only, made by the canvas that shows this.
*/
import type {CSSProperties} from 'react'

const NAVY = '#002885'
const BTN: CSSProperties = {height: 40, padding: '0 14px', background: NAVY, color: '#fff', border: 0, borderRight: '1px solid #8fa5e6', borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', whiteSpace: 'nowrap', cursor: 'pointer'}
const ON: CSSProperties = {...BTN, background: '#fff', color: NAVY}
/* in the phone's tools row: white buttons, 44px tall, as the rest of the row */
const ROW_BTN: CSSProperties = {flex: '0 0 auto', height: 44, padding: '0 14px', background: '#fff', color: '#1a1a1a', border: '1px solid #1a1a1a', borderRadius: 0, fontFamily: '"Gothic A1", sans-serif', fontSize: 15, fontWeight: 400, whiteSpace: 'nowrap', cursor: 'pointer', boxSizing: 'border-box'}
const ROW_ON: CSSProperties = {...ROW_BTN, background: '#e6e6e6', color: NAVY, border: `2px solid ${NAVY}`, fontWeight: 700}

const PLAYBACK: {value: string; label: string}[] = [{value: 'click', label: 'Click to play'}, {value: 'poster', label: 'Poster with play button'}, {value: 'autoplay', label: 'Autoplay'}]
const BACKGROUND: {value: string; label: string}[] = [{value: 'none', label: 'None'}, {value: 'black', label: 'Black'}, {value: 'white', label: 'White'}]

export function VideoSettings({item, onSet, onPoster, onEdit, variant = 'bar'}: {item: any; onSet: (field: string, value: unknown) => void; onPoster: () => void; onEdit: () => void; variant?: 'bar' | 'row'}) {
  const BTN_ = variant === 'row' ? ROW_BTN : BTN
  const ON_ = variant === 'row' ? ROW_ON : ON
  const playback: string = item?.videoPlayback ?? 'click'
  const muted = item?.videoMuted === true
  const bg: string = item?.videoPosterBackground ?? 'none'
  return (
    <>
      {PLAYBACK.map((o) => <button key={o.value} type="button" data-video-playback={o.value} aria-pressed={playback === o.value} style={playback === o.value ? ON_ : BTN_} onClick={() => onSet('videoPlayback', o.value)}>{o.label}</button>)}
      <button type="button" data-video-muted aria-pressed={muted} style={muted ? ON_ : BTN_} onClick={() => onSet('videoMuted', !muted)}>Mute audio</button>
      {playback === 'poster' && BACKGROUND.map((o) => <button key={o.value} type="button" data-video-bg={o.value} aria-pressed={bg === o.value} title="Poster background" style={bg === o.value ? ON_ : BTN_} onClick={() => onSet('videoPosterBackground', o.value)}>{o.label}</button>)}
      <button type="button" data-video-poster style={BTN_} onClick={onPoster}>Change poster</button>
      <button type="button" data-bar-edit style={BTN_} onClick={onEdit}>Edit</button>
    </>
  )
}
