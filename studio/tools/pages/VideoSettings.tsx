/*
  PAGES: a picked video's settings in the bar, one click each, no menu inside a menu. The words are the field titles in
  Structure (schemaTypes/videoFields.ts), shortened. Its link is typed under it (BlockFace's
  BlockFields); an upload and the caption stay in Structure: Edit opens it there.
  Each click is one change to that item only, made by the canvas that shows this.
*/
import {Swatch} from './PhoneChrome'
import {Group, IconButton, RButton} from '../button'

const PLAYBACK: {value: string; label: string; short: string}[] = [{value: 'click', label: 'Click to play', short: 'Click'}, {value: 'poster', label: 'Poster with play button', short: 'Poster'}, {value: 'autoplay', label: 'Autoplay', short: 'Auto'}]
const BACKGROUND: {value: string; label: string}[] = [{value: 'none', label: 'None'}, {value: 'black', label: 'Black'}, {value: 'white', label: 'White'}]

/** How a video starts: a piece on the page, or the one a case study opens with. */
export function PlaybackChoice({value, onSet}: {value: string; onSet: (v: string) => void}) {
  return <Group>{PLAYBACK.map((o) => <RButton key={o.value} data-video-playback={o.value} aria-label={o.label} title={o.label} aria-pressed={value === o.value} onClick={() => onSet(o.value)}>{o.short}</RButton>)}</Group>
}

export function VideoSettings({item, onSet, onPoster, onEdit, phone = false}: {item: any; onSet: (field: string, value: unknown) => void; onPoster: () => void; onEdit: () => void; phone?: boolean}) {
  const playback: string = item?.videoPlayback ?? 'click'
  const muted = item?.videoMuted === true
  const bg: string = item?.videoPosterBackground ?? 'none'
  /* the poster's background, only with Poster: beside the choice it belongs to, or on a phone a row of its own */
  const background = playback !== 'poster' ? null : <Group>{BACKGROUND.map((o) => <IconButton key={o.value} label={`Poster background ${o.label}`} on={bg === o.value} onPress={() => onSet('videoPosterBackground', o.value)} data-video-bg={o.value}>{o.value === 'none' ? 'None' : <Swatch color={o.value} />}</IconButton>)}</Group>
  return (
    <>
      {phone && background && <span style={{flex: '1 0 100%'}}>{background}</span>}
      <PlaybackChoice value={playback} onSet={(v) => onSet('videoPlayback', v)} />
      {!phone && background}
      <span style={{marginLeft: 'auto'}}><IconButton icon={muted ? 'muted' : 'sound'} label="Mute audio" on={muted} onPress={() => onSet('videoMuted', !muted)} data-video-muted="" /></span>
      <IconButton icon="picture" label="Change poster" onPress={onPoster} data-video-poster="" />
      <IconButton icon="edit" label="Edit" onPress={onEdit} data-bar-edit="" />
    </>
  )
}
