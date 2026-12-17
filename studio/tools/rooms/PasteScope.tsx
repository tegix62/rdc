/*
  Paste scope from contract: Chris pastes the scope section of his contract,
  the rule-based splitter proposes the room's scope fields and stages, he edits
  them here and presses "Use this". Nothing is written before that. Money
  lines are held back and shown only here.
  Spec: docs/superpowers/specs/2026-12-09-room-scope-and-timeline-design.md
*/
import {useEffect, useState} from 'react'
import {createPortal} from 'react-dom'
import {Button, Card, Flex, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {RoomsTextArea} from './RoomsTextArea'
import type {Env} from './Composer'
import {parseLooseDate} from '../../../src/lib/rooms/looseDate'
import {splitScope, type ScopeDraft} from '../../../src/lib/rooms/scopePaste'

type StageRow = {on: boolean; name: string; from: string; to: string; note: string}

export function PasteScope({env, room, onClose, reload, initialText}: {env: Env; room: Record<string, any> & {id: number}; onClose: () => void; reload: () => Promise<unknown>; /** text already pasted elsewhere (New room): read straight away */ initialText?: string}) {
  const [text, setText] = useState(initialText ?? '')
  const [draft, setDraft] = useState<ScopeDraft | null>(null)
  const [fields, setFields] = useState({deliverables: '', revisions: '', processLine: '', other: ''})
  const [stages, setStages] = useState<StageRow[]>([])
  const [start, setStart] = useState('')
  const [busy, setBusy] = useState(false)

  const read = () => {
    const d = splitScope(text)
    setDraft(d)
    setFields({deliverables: d.deliverables, revisions: d.revisions, processLine: d.processLine, other: d.other})
    setStages(d.stages.map((s) => ({on: true, name: s.name, from: s.fromWeek == null ? '' : String(s.fromWeek), to: s.toWeek == null ? '' : String(s.toWeek), note: s.note})))
  }
  useEffect(() => { if (initialText?.trim()) read() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const week = (v: string) => (v.trim() === '' ? null : Number(v))
  const use = async () => {
    if (busy) return
    if (stages.some((x) => x.on && ![x.from, x.to].every((v) => v.trim() === '' || /^\d+$/.test(v.trim())))) { env.onFail(new Error('Weeks are whole numbers, like 2 and 3.')); return }
    const startIso = !room.project_start && start.trim() ? parseLooseDate(start, new Date().toISOString().slice(0, 10)) : undefined
    if (startIso === null) { env.onFail(new Error('The start date doesn’t read as a date. Try “Dec 21” or “12/21/2026”.')); return }
    setBusy(true)
    try {
      await env.api(`/rooms/${room.id}/scope-apply`, {method: 'POST', json: {
        deliverables: fields.deliverables, revisions: fields.revisions, processLine: fields.processLine,
        projectStart: startIso || undefined,
        stages: stages.filter((s) => s.on && s.name.trim()).map((s) => ({name: s.name, fromWeek: week(s.from), toWeek: week(s.to), note: s.note})),
      }})
      await reload()
      onClose()
    } catch (e) { env.onFail(e) } finally { setBusy(false) }
  }
  const set = (i: number, patch: Partial<StageRow>) => setStages((all) => all.map((s, k) => (k === i ? {...s, ...patch} : s)))
  const now = (v: string | null | undefined) => (v ? <Text size={0} muted data-now style={{whiteSpace: 'pre-line'}}>Now: {v}</Text> : null)
  const area = (label: string, key: keyof typeof fields, current?: string | null) => (
    <Stack gap={2}>
      <Text size={1} weight="medium">{label}</Text>
      {key !== 'other' && now(current)}
      <RoomsTextArea fontSize={1} rows={3} aria-label={label} value={fields[key]} onChange={(e) => { const v = e.currentTarget.value; setFields((f) => ({...f, [key]: v})) }} />
    </Stack>
  )

  return createPortal(
    <div role="dialog" aria-label="Paste scope from contract" style={{position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.35)', display: 'grid', placeItems: 'center', padding: 16}}
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <Card padding={3} border style={{width: 'min(720px, 100%)', maxHeight: '90vh', overflow: 'auto', borderRadius: 0}}>
        {!draft ? (
          <Stack gap={3}>
            <Text size={1} weight="semibold">Paste scope from contract</Text>
            <Text size={1} muted>Paste the scope section. You’ll see what it found and can change anything before it goes in the room. Prices and fees are kept out.</Text>
            <RoomsTextArea fontSize={1} rows={10} aria-label="Contract scope" value={text} onChange={(e) => setText(e.currentTarget.value)} />
            <Flex gap={2} justify="flex-end">
              <Button fontSize={1} mode="ghost" text="Cancel" onClick={onClose} />
              <Button fontSize={1} tone="primary" text="Read it" disabled={!text.trim()} onClick={read} />
            </Flex>
          </Stack>
        ) : (
          <Stack gap={3}>
            <Text size={1} weight="semibold">Check it, then use it</Text>
            {area('Final deliverables', 'deliverables', room.scope_deliverables)}
            {area('Revisions included', 'revisions', room.scope_revisions)}
            {area('Process vs. final', 'processLine', room.scope_process_line)}
            {!room.project_start && (
              <Stack gap={2}>
                <Text size={1} weight="medium">Project start date (optional, any format)</Text>
                <RoomsTextInput fontSize={1} aria-label="Project start date" value={start} onChange={(e) => setStart(e.currentTarget.value)} />
              </Stack>
            )}
            <Stack gap={2}>
              <Text size={1} weight="medium">Stages</Text>
              <Text size={0} muted>Untick any you don’t want. A stage with the same name is updated, not added twice.</Text>
              {stages.length === 0 && <Text size={1} muted>No stage table found.</Text>}
              {stages.map((s, i) => (
                <Flex key={i} gap={2} align="center" data-proposed-stage>
                  <input type="checkbox" aria-label={`Use stage ${s.name}`} checked={s.on} onChange={(e) => set(i, {on: e.currentTarget.checked})} />
                  <RoomsTextInput fontSize={1} aria-label={`Stage ${i + 1} name`} value={s.name} onChange={(e) => set(i, {name: e.currentTarget.value})} />
                  <div style={{width: 56}}><RoomsTextInput fontSize={1} aria-label={`Stage ${i + 1} first week`} value={s.from} onChange={(e) => set(i, {from: e.currentTarget.value})} /></div>
                  <div style={{width: 56}}><RoomsTextInput fontSize={1} aria-label={`Stage ${i + 1} last week`} value={s.to} onChange={(e) => set(i, {to: e.currentTarget.value})} /></div>
                  <RoomsTextInput fontSize={1} aria-label={`Stage ${i + 1} what happens`} value={s.note} onChange={(e) => set(i, {note: e.currentTarget.value})} />
                </Flex>
              ))}
            </Stack>
            {draft.leftOutMoney.length > 0 && (
              <Stack gap={2}>
                <Text size={1} weight="medium">Left out: money</Text>
                <ul data-left-out style={{margin: 0, paddingLeft: 18}}>{draft.leftOutMoney.map((m, i) => <li key={i}><Text size={1} muted>{m}</Text></li>)}</ul>
              </Stack>
            )}
            <Stack gap={2}>
              <Text size={1} weight="medium">Other notes</Text>
              <Text size={0} muted>Text it couldn’t place. Not saved; copy what you want somewhere first.</Text>
              <RoomsTextArea fontSize={1} rows={3} aria-label="Other notes" value={fields.other} onChange={(e) => { const v = e.currentTarget.value; setFields((f) => ({...f, other: v})) }} />
            </Stack>
            <Flex gap={2} justify="flex-end">
              <Button fontSize={1} mode="ghost" text="Cancel" onClick={onClose} disabled={busy} />
              <Button fontSize={1} tone="primary" text="Use this" onClick={use} disabled={busy} />
            </Flex>
          </Stack>
        )}
      </Card>
    </div>,
    document.body,
  )
}
