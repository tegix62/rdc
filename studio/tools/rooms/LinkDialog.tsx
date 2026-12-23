/*
  "Who is this for?": the first person in a room, asked for where it is
  needed (the first Send, or Copy link with nobody yet), then their link
  shown once with Copy. Hard edges, one panel over the page.
*/
import {useState} from 'react'
import {createPortal} from 'react-dom'
import {Box, Card, Flex, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {RButton} from './ui/RButton'

export function LinkDialog({title, hint, action, onSubmit, onClose}: {
  title: string; hint?: string; action: string
  /** adds the person (and does whatever else the action does); gives back their link, or null if it failed */
  onSubmit: (name: string, email: string) => Promise<{name: string; link: string} | null>
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{name: string; link: string} | null>(null)
  const [copied, setCopied] = useState(false)
  const submit = async () => {
    if (!name.trim() || busy) return
    setBusy(true)
    try { setDone(await onSubmit(name.trim(), email.trim())) } finally { setBusy(false) }
  }
  // drawn at the top of the page: inside the sticky form column it would sit under the preview
  return createPortal(
    <div role="dialog" aria-label={title} style={{position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.35)', display: 'grid', placeItems: 'center', padding: 16}}
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <Card padding={3} border style={{width: 'min(480px, 100%)', borderRadius: 0}}>
        {done ? (
          <Stack gap={3} data-new-link>
            <Text size={1} weight="semibold">{done.name}&rsquo;s link</Text>
            <Text size={1} muted>Shown once. Copy it and text or email it to them; it opens the room without a password.</Text>
            <Flex gap={2}>
              <Box flex={1}><RoomsTextInput fontSize={1} readOnly value={done.link} onFocus={(e) => e.currentTarget.select()} /></Box>
              <RButton small onClick={async () => { await navigator.clipboard.writeText(done.link); setCopied(true) }}>{copied ? 'Copied' : 'Copy'}</RButton>
            </Flex>
            <Flex justify="flex-end"><RButton small onClick={onClose}>Done</RButton></Flex>
          </Stack>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); submit() }}>
            <Stack gap={3}>
              <Text size={1} weight="semibold">{title}</Text>
              {hint && <Text size={1} muted>{hint}</Text>}
              <RoomsTextInput fontSize={1} autoFocus aria-label="Their name" placeholder="Their name" value={name} onChange={(e) => setName(e.currentTarget.value)} />
              <RoomsTextInput fontSize={1} aria-label="Their email" placeholder="Their email (optional)" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
              <Flex gap={2} justify="flex-end">
                <RButton small variant="quiet" disabled={busy} onClick={onClose}>Cancel</RButton>
                <RButton small variant="primary" type="submit" disabled={busy || !name.trim()}>{busy ? 'One moment…' : action}</RButton>
              </Flex>
            </Stack>
          </form>
        )}
      </Card>
    </div>,
    document.body,
  )
}
