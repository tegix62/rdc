/*
  "For you": the questions this update asks. The client answers Yes / No in
  the room; an answer that came by text, email or a call is logged here and
  the room shows the question answered.
*/
import {Box, Card, Flex, Stack, Text} from '@sanity/ui'
import {RoomsTextInput} from './RoomsTextInput'
import {RButton} from '../button'
import {useKeptDraft} from './keptDraft'

export type Question = {id: number; body: string; answer?: 'yes' | 'no' | null; answered_by_person_id?: number | null}

export function ForYou({updateId, questions, sent, onAdd, onAnswer, onRemove}: {
  updateId: number; questions: Question[]; sent: boolean
  onAdd: (body: string) => Promise<unknown>
  onAnswer: (id: number, answer: 'yes' | 'no' | null) => Promise<unknown>
  onRemove: (id: number) => Promise<unknown>
}) {
  const [{text}, set] = useKeptDraft(`rooms.question.${updateId}`, {text: ''})
  const add = async () => {
    const body = text.trim()
    if (!body) return
    await onAdd(body)
    set({text: ''})
  }
  return (
    <Stack gap={2} data-for-you>
      <Flex gap={2}>
        <Box flex={1}>
          <RoomsTextInput fontSize={1} padding={2} aria-label="New question" placeholder="A yes / no question, e.g. Keep the half-moon inside the name?" value={text}
            onChange={(e) => set({text: e.currentTarget.value})} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
        </Box>
        <RButton small disabled={!text.trim()} onClick={add}>Add question</RButton>
      </Flex>
      {questions.map((q) => (
        <Card key={q.id} data-question={q.id} padding={2} border>
          <Stack gap={2}>
            <Text size={1}>{q.body}</Text>
            <Flex gap={1} align="center" wrap="wrap">
              {q.answer ? (
                <>
                  <Text size={1} weight="medium">Answered: {q.answer === 'yes' ? 'Yes' : 'No'}{q.answered_by_person_id ? ', in the room' : ', logged by you'}</Text>
                  {!q.answered_by_person_id && <RButton small variant="quiet" onClick={() => onAnswer(q.id, null)}>Clear</RButton>}
                </>
              ) : (
                <>
                  <Text size={1} muted>Waiting.</Text>
                  <RButton small onClick={() => onAnswer(q.id, 'yes')}>They answered: Yes</RButton>
                  <RButton small onClick={() => onAnswer(q.id, 'no')}>They answered: No</RButton>
                  {!sent && <RButton small variant="quiet" takesAway onClick={() => onRemove(q.id)}>Remove</RButton>}
                </>
              )}
            </Flex>
          </Stack>
        </Card>
      ))}
    </Stack>
  )
}
