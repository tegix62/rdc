/*
  PAGES: a picked video's settings in the bar, one click each, no menu inside a menu. The words are the field titles in
  Structure (schemaTypes/videoFields.ts), shortened. The address (url, file) stays in Structure: Edit opens it there.
  Each click is one change to that item only, made by the canvas that shows this.
*/
import type {CSSProperties} from 'react'
import {Group, IconButton, Swatch, phoneBtn} from './PhoneChrome'

const NAVY = '#002885'
const BTN: CSSProperties = {height: 40, padding: '0 14px', background: NAVY, color: '#fff', border: 0, borderRight: '1px solid #8fa5e6', borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', whiteSpace: 'nowrap', cursor: 'pointer'}
const ON: CSSProperties = {...BTN, background: '#fff', color: NAVY}
const PLAYBACK: {value: string; label: string; short: string}[] = [{value: 'click', label: 'Click to play', short: 'Click'}, {value: 'poster', label: 'Poster with play button', short: 'Poster'}, {value: 'autoplay', label: 'Autoplay', short: 'Auto'}]
const BACKGROUND: {value: string; label: string}[] = [{value: 'none', label: 'None'}, {value: 'black', label: 'Black'}, {value: 'white', label: 'White'}]

export function VideoSettings({item, onSet, onPoster, onEdit, variant = 'bar'}: {item: any; onSet: (field: string, value: unknown) => void; onPoster: () => void; onEdit: () => void; variant?: 'bar' | 'row'}) {
  const playback: string = item?.videoPlayback ?? 'click'
  const muted = item?.videoMuted === true
  const bg: string = item?.videoPosterBackground ?? 'none'
  /* on a phone: the same in icons; the poster's background is a row of its own, and only with Poster */
  if (variant === 'row') return (
    <>
      {playback === 'poster' && <span style={{flex: '1 0 100%'}}><Group>{BACKGROUND.map((o) => <IconButton key={o.value} label={`Poster background ${o.label}`} on={bg === o.value} onPress={() => onSet('videoPosterBackground', o.value)} data-video-bg={o.value}>{o.value === 'none' ? 'None' : <Swatch color={o.value} />}</IconButton>)}</Group></span>}
      <Group>{PLAYBACK.map((o) => <button key={o.value} type="button" data-video-playback={o.value} aria-label={o.label} aria-pressed={playback === o.value} style={phoneBtn(playback === o.value)} onClick={() => onSet('videoPlayback', o.value)}>{o.short}</button>)}</Group>
      <span style={{marginLeft: 'auto'}}><IconButton icon={muted ? 'muted' : 'sound'} label="Mute audio" on={muted} onPress={() => onSet('videoMuted', !muted)} data-video-muted="" /></span>
      <IconButton icon="picture" label="Change poster" onPress={onPoster} data-video-poster="" />
      <IconButton icon="edit" label="Edit" onPress={onEdit} data-bar-edit="" />
    </>
  )
  return (
    <>
      {PLAYBACK.map((o) => <button key={o.value} type="button" data-video-playback={o.value} aria-pressed={playback === o.value} style={playback === o.value ? ON : BTN} onClick={() => onSet('videoPlayback', o.value)}>{o.label}</button>)}
      <button type="button" data-video-muted aria-pressed={muted} style={muted ? ON : BTN} onClick={() => onSet('videoMuted', !muted)}>Mute audio</button>
      {playback === 'poster' && BACKGROUND.map((o) => <button key={o.value} type="button" data-video-bg={o.value} aria-pressed={bg === o.value} title="Poster background" style={bg === o.value ? ON : BTN} onClick={() => onSet('videoPosterBackground', o.value)}>{o.label}</button>)}
      <button type="button" data-video-poster style={BTN} onClick={onPoster}>Change poster</button>
      <button type="button" data-bar-edit style={BTN} onClick={onEdit}>Edit</button>
    </>
  )
}
