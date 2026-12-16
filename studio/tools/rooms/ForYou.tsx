/*
  "For you": the questions this update asks. The client answers Yes / No in
  the room; an answer that came by text, email or a call is logged here and
  the room shows the question answered.
*/
import {useState} from 'react'
import {Box, Button, Card, Flex, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'

export type Question = {id: number; body: string; answer?: 'yes' | 'no' | null; answered_by_person_id?: number | null}

export function ForYou({questions, sent, onAdd, onAnswer, onRemove}: {
  questions: Question[]; sent: boolean
  onAdd: (body: string) => Promise<unknown>
  onAnswer: (id: number, answer: 'yes' | 'no' | null) => Promise<unknown>
  onRemove: (id: number) => Promise<unknown>
}) {
  const [text, setText] = useState('')
  const add = async () => {
    const body = text.trim()
    if (!body) return
    await onAdd(body)
    setText('')
  }
  return (
    <Stack gap={2} data-for-you>
      <Flex gap={2}>
        <Box flex={1}>
          <RoomsTextInput fontSize={1} padding={2} aria-label="New question" placeholder="A yes / no question, e.g. Keep the half-moon inside the name?" value={text}
            onChange={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
        </Box>
        <Button fontSize={1} padding={2} mode="ghost" text="Add question" disabled={!text.trim()} onClick={add} />
      </Flex>
      {questions.map((q) => (
        <Card key={q.id} data-question={q.id} padding={2} border>
          <Stack gap={2}>
            <Text size={1}>{q.body}</Text>
            <Flex gap={1} align="center" wrap="wrap">
              {q.answer ? (
                <>
                  <Text size={1} weight="medium">Answered: {q.answer === 'yes' ? 'Yes' : 'No'}{q.answered_by_person_id ? ', in the room' : ', logged by you'}</Text>
                  {!q.answered_by_person_id && <Button fontSize={1} padding={1} mode="bleed" text="Clear" onClick={() => onAnswer(q.id, null)} />}
                </>
              ) : (
                <>
                  <Text size={1} muted>Waiting.</Text>
                  <Button fontSize={1} padding={1} mode="ghost" text="They answered: Yes" onClick={() => onAnswer(q.id, 'yes')} />
                  <Button fontSize={1} padding={1} mode="ghost" text="They answered: No" onClick={() => onAnswer(q.id, 'no')} />
                  {!sent && <Button fontSize={1} padding={1} mode="bleed" tone="critical" text="Remove" onClick={() => onRemove(q.id)} />}
                </>
              )}
            </Flex>
          </Stack>
        </Card>
      ))}
    </Stack>
  )
}
