/*
  THE PARTS PAGE (public/parts/): every shared part of the Studio's tools, drawn by the tools' own code, so Chris can
  point at one and ask for a change. This file only arranges them. Built by scripts/build-parts.mjs.

  A part that looks different on a phone asks the window how wide it is, so those stand in a frame of their own: the
  frame runs this same script, and window.__PART says which part to draw.
*/
import {useLayoutEffect, useRef, useState} from 'react'
import type {ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Card, LayerProvider, ThemeProvider} from '@sanity/ui'
import {buildTheme} from '@sanity/ui/theme'
import {COLOR, FONT, LABEL} from '../../studio/tools/look'
import {FAINT, SELECTED} from '../../studio/tools/buttonStyle'
import {Group, IconButton, RButton, R_CSS} from '../../studio/tools/button'
import {Icon} from '../../studio/tools/icons'
import {WorkPicker} from '../../studio/tools/WorkPicker'
import type {IconName} from '../../studio/tools/icons'
/* the two lists are not exported: the build adds these to what it reads, the files stay as they are */
// @ts-ignore
import {PARTS_ICONS, PARTS_GRIDS} from '../../studio/tools/icons'
// @ts-ignore
import {PARTS_ROOMS_CSS} from '../../studio/tools/RoomsTool'
import {BAR_H, ToolBar} from '../../studio/tools/ToolBar'
import {DocList} from '../../studio/tools/DocList'
import type {DocGroup} from '../../studio/tools/DocList'
import {useNarrow} from '../../studio/tools/rooms/narrow'
import {RoomsTextInput} from '../../studio/tools/rooms/RoomsTextInput'
import {RoomsTextArea} from '../../studio/tools/rooms/RoomsTextArea'
import {RoomsCheckbox} from '../../studio/tools/rooms/RoomsCheckbox'
import {PageSettings} from '../../studio/tools/pages/PageSettings'
import {TypeWords, WordTools} from '../../studio/tools/pages/TypeWords'
import {drawnRuns} from '../../studio/tools/pages/DrawnWords'

const nothing = () => {}
const theme = buildTheme()
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

const CSS = `
html, body { margin: 0; background: ${COLOR.white}; color: ${COLOR.ink}; color-scheme: light; -webkit-text-size-adjust: 100%; }
body { font-family: ${FONT.body}; font-size: 15px; line-height: 22px; }
${R_CSS}
[data-typing] p { margin: 0; }
`
const PAGE_CSS = `
.page { max-width: 1040px; margin: 0 auto; padding: 0 16px 64px; }
@media (min-width: 700.02px) { .page { padding: 0 32px 96px; } }
h1, h2, h3 { font-family: ${FONT.head}; margin: 0; color: ${COLOR.ink}; }
h1 { font-size: 32px; line-height: 38px; font-weight: 700; padding: 32px 0 8px; }
h2 { font-size: 22px; line-height: 28px; font-weight: 700; margin-bottom: 24px; }
h3 { font-size: 15px; line-height: 22px; font-weight: 700; margin-bottom: 12px; }
p { margin: 0; }
.lead { max-width: 560px; }
.jump { display: flex; flex-wrap: wrap; column-gap: 20px; padding: 16px 0 24px; }
.jump a { color: ${COLOR.navy}; font: 600 15px/32px ${FONT.head}; text-decoration: none; }
section { border-top: 1px solid ${COLOR.navy}; padding: 32px 0 40px; scroll-margin-top: 0; }
.part + .part { margin-top: 40px; }
.note { margin-top: 12px; max-width: 640px; overflow-wrap: anywhere; }
.note code { display: block; font: 500 13px/20px ${FONT.head}; color: ${COLOR.navy}; }
.name { font: 600 13px/18px ${FONT.head}; overflow-wrap: anywhere; }
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 24px 12px; }
.tile { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; color: ${COLOR.navy}; }
.tile .name { color: ${COLOR.ink}; }
.states { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 16px; }
@media (min-width: 900px) { .states { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
.state { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-width: 0; }
.state [data-rbutton-reason] { max-width: 100%; }
.row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 24px 40px; }
.row > .part { flex: 0 1 362px; min-width: 0; margin-top: 0; }
.box { border: 1px solid ${COLOR.navy}; box-sizing: border-box; max-width: 100%; }
iframe { display: block; border: 0; }
`

/* ---------- the parts that live in a frame of their own ---------- */

function BarPart() {
  const narrow = useNarrow()
  return (
    <ToolBar back={{label: 'Back', onPress: nothing}} name="Halfmoon" onName={nothing}
      middle={narrow ? undefined : <><RButton onClick={nothing}><Icon name="shuffle" />Shuffle</RButton><RButton aria-pressed onClick={nothing}><Icon name="six" />Six</RButton></>}
      history={{canUndo: true, undo: nothing, canRedo: false, redo: nothing}}
      actions={<RButton variant="primary" onClick={nothing}>Publish</RButton>} />
  )
}

const listGroups = (on: string, open: (k: string) => void): DocGroup[] => {
  const row = (key: string, name: string, more?: {note: string; alert?: boolean}) => ({key, name, on: on === key, onPress: () => open(key), ...more})
  return [
    {title: 'Clients', add: {type: 'room', label: 'New room', onPress: nothing}, rows: [row('a', 'Halfmoon'), row('b', 'Juniper Coffee', {note: 'Next update due Friday'}), row('c', 'Northside Barbell', {note: 'Update overdue since Monday', alert: true})]},
    {title: 'Finished', add: {type: 'page', label: 'New page', onPress: nothing}, rows: [row('d', 'Hug a Mug'), row('e', 'Dumpstat')]},
  ]
}
function ListPart({phone}: {phone?: boolean}) {
  const [on, open] = useState('a')
  return <DocList title={phone ? 'Rooms' : undefined} onBack={phone ? nothing : undefined} width={phone ? '100%' : 280} groups={listGroups(on, open)} foot={{label: 'Settings', on: on === 'settings', onPress: () => open('settings')}} />
}

function FieldsPart() {
  const [name, setName] = useState('Halfmoon')
  const [words, setWords] = useState('Here are the first sketches.')
  const [on, setOn] = useState(true)
  const field = {display: 'flex', flexDirection: 'column', gap: 4} as const
  return (
    <ThemeProvider theme={theme}>
      <LayerProvider>
        <Card>
          <div data-rooms-root style={{display: 'flex', flexDirection: 'column', gap: 16}}>
            <style>{PARTS_ROOMS_CSS}</style>
            <label style={field}><span style={LABEL}>Text box</span><RoomsTextInput value={name} onChange={(e) => setName(e.currentTarget.value)} /></label>
            <label style={field}><span style={LABEL}>Text area</span><RoomsTextArea rows={3} value={words} onChange={(e) => setWords(e.currentTarget.value)} /></label>
            <label style={{display: 'flex', alignItems: 'center', gap: 12, minHeight: 44}}><RoomsCheckbox checked={on} onChange={(e) => setOn(e.currentTarget.checked)} /><span style={LABEL}>Checkbox</span></label>
          </div>
        </Card>
      </LayerProvider>
    </ThemeProvider>
  )
}

const FRAMED = {'bar': BarPart, 'list-phone': () => <ListPart phone />, 'fields-phone': FieldsPart}

/* A frame `width` wide, which the part inside takes for the width of its screen. Wider than the room there is, it is shown smaller. */
function Frame({part, title, width, min = 0, height}: {part: keyof typeof FRAMED; title: string; width: number; /** never narrower inside than this */ min?: number; height?: number}) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(width)
  const [doc] = useState(() => {
    const code = document.getElementById('parts-code')!.textContent!
    const fonts = document.querySelector<HTMLLinkElement>('link[rel=stylesheet]')!.outerHTML
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${fonts}</head><body><div id="root"></div><script>window.__PART=${JSON.stringify(part)}</script><script id="parts-code">${code}</script></body></html>`
  })
  useLayoutEffect(() => {
    const el = box.current!.parentElement!
    const read = () => setRoom(el.clientWidth - 2 /* the box's line */)
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const inside = Math.max(min, Math.min(width, room)), scale = Math.min(1, room / inside)
  return (
    <div ref={box} className="box" style={{/* what draws its own line on a side gets no second one there */ ...(part === 'list-phone' && {borderRight: 0}), ...(part === 'bar' && {borderBottom: 0}), width: inside * scale + (part === 'list-phone' ? 1 : 2), height: height ? height * scale + (part === 'bar' ? 1 : 2) : undefined, overflow: 'hidden'}}>
      <iframe title={title} data-frame={part} data-width={inside} srcDoc={doc} style={{width: inside, height: height ?? 200, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: '0 0'}} />
    </div>
  )
}

/* ---------- the page ---------- */

function Part({name, file, children, note}: {name?: string; file: string; note: string; children: ReactNode}) {
  return (
    <div className="part">
      {name && <h3>{name}</h3>}
      {children}
      <p className="note">{note}<code>{file}</code></p>
    </div>
  )
}
function Section({id, title, children}: {id: string; title: string; children: ReactNode}) {
  return <section id={id} data-section={id}><h2>{title}</h2>{children}</section>
}

const USES: Record<string, string> = {ink: 'Words', navy: 'What can be pressed', navyDark: 'A filled button while pressed', gray: 'A button while pressed', white: 'The page', alert: 'Errors and removing'}
function Colors() {
  const all = [...Object.entries(COLOR).map(([k, v]) => [k, v, USES[k] ?? '']), ['faint', FAINT, 'A button that does nothing now']]
  return (
    <Part file="studio/tools/look.ts (faint is in studio/tools/buttonStyle.ts)" note="Every color the tools use for words and buttons.">
      <div className="tiles">
        {all.map(([name, hex, use]) => (
          <div key={name} className="tile">
            <span style={{width: 72, height: 72, background: hex, boxShadow: `0 0 0 1px ${COLOR.navy}`}} />
            <span className="name">{name}<br />{hex}</span>
            <span style={{color: COLOR.ink, fontSize: 13, lineHeight: '18px'}}>{use}</span>
          </div>
        ))}
      </div>
    </Part>
  )
}

function Type() {
  const line = (family: string, size: number, weight: number, words: string, what: string) => (
    <div style={{marginBottom: 16}}>
      <div style={{fontFamily: family, fontSize: size, fontWeight: weight, lineHeight: 1.3}}>{words}</div>
      <div className="name" style={{color: COLOR.navy}}>{what}</div>
    </div>
  )
  return (
    <Part file="studio/tools/look.ts" note="Two typefaces. Inter Tight for names and buttons, Gothic A1 for what is read.">
      {line(FONT.head, 22, 700, 'Inter Tight 0123456789', 'Inter Tight')}
      {line(FONT.body, 22, 400, 'Gothic A1 0123456789', 'Gothic A1')}
      <div style={{marginBottom: 16}}><div style={LABEL}>The name over a field</div><div className="name" style={{color: COLOR.navy}}>Inter Tight {LABEL.fontSize}</div></div>
      {line(FONT.head, 15, 600, 'A button', 'Inter Tight 15')}
      {line(FONT.body, 15, 400, 'A sentence in a list or under a button.', 'Gothic A1 15')}
      <div><span style={{display: 'inline-block', fontFamily: FONT.head, fontSize: 15, paddingBottom: 8, ...SELECTED}}>Chosen</span><div className="name" style={{color: COLOR.navy}}>What is chosen is bold with a navy line under it</div></div>
    </Part>
  )
}

const KINDS = [
  {id: 'quiet', name: 'Quiet', word: 'Edit', props: {}, note: 'The usual button: navy words, no box.'},
  {id: 'primary', name: 'Primary', word: 'Publish', props: {variant: 'primary' as const}, note: 'The one main thing on a screen.'},
  {id: 'small', name: 'Small', word: 'Copy', props: {small: true}, note: 'Inside a panel or a row. A finger still gets the full height.'},
  {id: 'takes-away', name: 'Takes away', word: 'Remove', props: {takesAway: true}, note: 'Remove, Delete, Turn off.'},
]
const STATES = [
  {id: 'rest', name: 'Rest', props: {}},
  {id: 'chosen', name: 'Chosen', props: {'aria-pressed': true}},
  {id: 'disabled', name: 'Disabled', props: {disabled: true}},
  {id: 'reason', name: 'Disabled with reason', props: {disabledReason: 'Add a title first'}},
  {id: 'busy', name: 'Busy', props: {busy: true, progress: 0.6}},
  {id: 'confirm', name: 'Confirm', props: {confirm: true}},
]
function Buttons() {
  return (
    <>
      {KINDS.map((k) => (
        <Part key={k.id} name={k.name} file="studio/tools/button.tsx, studio/tools/buttonStyle.ts" note={k.note}>
          <div className="states" data-kind={k.id}>
            {STATES.map((s) => (
              <div key={s.id} className="state" data-shows={s.id}>
                <span className="name">{s.name}</span>
                <RButton {...k.props} {...s.props} edge={s.id !== 'confirm'} onClick={nothing}>{s.id === 'confirm' ? `Yes, ${k.word.toLowerCase()}` : k.word}</RButton>
              </div>
            ))}
          </div>
        </Part>
      ))}
      <Part name="Icon buttons" file="studio/tools/button.tsx" note="A button that is only its icon, and choices of one thing side by side.">
        <div className="row">
          <div className="state"><span className="name">Rest</span><IconButton icon="edit" label="Edit" onPress={nothing} /></div>
          <div className="state"><span className="name">Chosen</span><IconButton icon="edit" label="Edit" on onPress={nothing} /></div>
          <div className="state"><span className="name">Disabled</span><IconButton icon="edit" label="Edit" off onPress={nothing} /></div>
          <div className="state"><span className="name">Side by side</span><Widths /></div>
        </div>
      </Part>
    </>
  )
}
function Widths() {
  const [w, setW] = useState<IconName>('normal')
  return <Group>{(['normal', 'wide', 'edge'] as const).map((n) => <IconButton key={n} icon={n} label={cap(n)} on={w === n} onPress={() => setW(n)} />)}</Group>
}

function Tiles({names, label}: {names: string[]; label: (n: string) => string}) {
  return (
    <div className="tiles">
      {names.map((n) => <div key={n} className="tile"><Icon name={n as IconName} /><span className="name" data-name={n}>{label(n)}</span></div>)}
    </div>
  )
}

function Picker() {
  const [chosen, setChosen] = useState<string[]>(['a'])
  const items = ['Halfmoon', 'Alpha Club', 'Beta Coffee'].map((title) => ({_id: title[0].toLowerCase(), title, src: null}))
  return (
    <Part file="studio/tools/WorkPicker.tsx" note="Projects and pieces by picture and name, with search. A picture's case study link, what a piece belongs to, and Home's projects.">
      <div className="box" style={{padding: 12, maxWidth: 360}}><WorkPicker numbered items={items} chosen={chosen} onPick={(id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))} /></div>
    </Part>
  )
}

function Words() {
  const [typing, setTyping] = useState(false)
  const [body, setBody] = useState<any[]>([{_type: 'block', _key: 'a', style: 'normal', markDefs: [], children: [{_type: 'span', _key: 's', text: 'Press these words, choose some, then press a button below.', marks: []}]}])
  return (
    <Part file="studio/tools/pages/TypeWords.tsx" note="Bold, Italic, two headings, lists, Quote, Link and Add here, while words are typed. Pages and posts have it. Rooms type in the same way but without this bar.">
      <div className="box" style={{padding: 12, maxWidth: 480, marginBottom: 12}}>
        {typing
          ? <TypeWords body={body} at="a" onDone={setBody} onStop={() => setTyping(false)} />
          : <div data-type-here onClick={() => setTyping(true)} style={{cursor: 'text', minHeight: 24}}>{body.map((p) => <p key={p._key} style={{fontWeight: p.style === 'normal' ? 400 : 700}}>{drawnRuns((p.children ?? []).map((c: any) => ({text: c.text, marks: c.marks ?? []})))}</p>)}</div>}
      </div>
      <div data-word-bar style={{display: 'flex', alignItems: 'center', flexWrap: 'wrap', width: 'max-content', maxWidth: '100%', minHeight: 44, margin: 2, boxShadow: `0 0 0 2px ${COLOR.navy}`}}><WordTools onAdd={nothing} /></div>
    </Part>
  )
}

const SAMPLE = {_id: 'sample', _type: 'caseStudy', pageType: 'Case Study', title: 'Halfmoon', slug: {current: 'halfmoon'}, seoDescription: 'A name and a look for a small bakery.', category: ''}

function Page() {
  const narrow = useNarrow()
  const sections = [['colors', 'Colors'], ['type', 'Type'], ['buttons', 'Buttons'], ['icons', 'Icons'], ['grids', 'Grids'], ['bar', 'Top bar'], ['list', 'List'], ['fields', 'Fields'], ['words', 'Word bar'], ['picker', 'Choosing work']]
  return (
    <main className="page">
      <style>{PAGE_CSS}</style>
      <h1>Parts</h1>
      <p className="lead">What the Pages and Rooms tools are made of, drawn by their own code. Point at a part and say what to change.</p>
      <nav className="jump">{sections.map(([id, name]) => <a key={id} href={`#${id}`}>{name}</a>)}</nav>
      <Section id="colors" title="Colors"><Colors /></Section>
      <Section id="type" title="Type"><Type /></Section>
      <Section id="buttons" title="Buttons"><Buttons /></Section>
      <Section id="icons" title="Icons">
        <Part file="studio/tools/icons.tsx" note="Every line icon, with its name in the code."><Tiles names={PARTS_ICONS} label={(n) => n} /></Part>
      </Section>
      <Section id="grids" title="Grids' pictures">
        <Part file="studio/tools/icons.tsx" note="One picture for each grid, the same in Pages and Rooms."><Tiles names={PARTS_GRIDS} label={cap} /></Part>
      </Section>
      <Section id="bar" title="Top bar">
        <Part name="On a computer" file="studio/tools/ToolBar.tsx" note="Back, the name, then Undo, Redo and what this screen can do. Shuffle and the grid are what Pages puts after the name.">
          <Frame part="bar" title="Top bar on a computer" width={976} min={760} height={BAR_H} />
        </Part>
        <Part name="On a phone" file="studio/tools/ToolBar.tsx" note="The same bar, 390 wide.">
          <Frame part="bar" title="Top bar on a phone" width={390} min={390} height={BAR_H} />
        </Part>
      </Section>
      <Section id="list" title="List">
        <div className="row">
          <Part name="On a computer" file="studio/tools/DocList.tsx" note="Groups, a plus to make a new one, the open row, a note, and an alert note. It opens over the work from the back arrow.">
            <div className="box" data-list-computer style={{width: 281, borderRight: 0 /* the list has its own */}}><ListPart /></div>
          </Part>
          <Part name="On a phone" file="studio/tools/DocList.tsx" note="The same list as a screen of its own.">
            <Frame part="list-phone" title="The list on a phone" width={320} />
          </Part>
        </div>
      </Section>
      <Section id="fields" title="Fields">
        <div className="row">
          <Part name="Rooms, on a phone" file="studio/tools/rooms/RoomsTextInput.tsx, RoomsTextArea.tsx, RoomsCheckbox.tsx" note="Plain boxes, so an iPhone draws the page properly. On a computer these show Sanity's own boxes.">
            <Frame part="fields-phone" title="Rooms fields on a phone" width={320} />
          </Part>
          <Part name="Page settings" file="studio/tools/pages/PageSettings.tsx" note="What is set about a page as a whole. Only Pages uses these boxes.">
            <div className="box" data-page-fields style={{position: 'relative', width: 362, height: 740, overflow: 'hidden'}}>
              <PageSettings doc={SAMPLE} open phone={narrow} write={nothing} onClose={nothing} />
            </div>
          </Part>
        </div>
      </Section>
      <Section id="words" title="Word bar"><Words /></Section>
      <Section id="picker" title="Choosing work"><Picker /></Section>
    </main>
  )
}

const which = (window as any).__PART as keyof typeof FRAMED | undefined
document.head.appendChild(Object.assign(document.createElement('style'), {textContent: CSS}))
const root = document.getElementById('root')!
if (which) {
  const One = FRAMED[which]
  /* room round a part that does not reach the edges itself; and the frame as tall as what is in it */
  if (which === 'fields-phone') root.style.padding = '16px'
  root.style.display = 'flow-root'
  const frame = window.frameElement as HTMLIFrameElement | null
  if (frame && which !== 'bar') new ResizeObserver(() => { frame.style.height = `${root.offsetHeight}px` }).observe(root)
  createRoot(root).render(<One />)
} else createRoot(root).render(<Page />)
