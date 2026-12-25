import { ROUNDS } from '@/data/interviews'
import { PROJECT_QUESTIONS, type ProjectQuestion } from '@/data/projectQuestions'
import { drawProjectRound, PROJECT_ROUND } from '@/lib/projectRound'
import type { RoleId } from '@/data/roles'
import { notesFor } from './notes'
import type { QuestionNotes } from './notes/types'

/** `id` is kept in the database while an interview runs. */
export type Question = { id: string; text: string; notes: QuestionNotes }
/** What the interviewer is told about the round. */
export type RoundFacts = { id: string; label: string; opening: string }

const MENTAL_MATHS = 'q-mental'
const rounds = Object.values(ROUNDS).flat().filter(({ id }) => id !== MENTAL_MATHS)

const fixed = rounds.flatMap(({ id, script }) =>
  script.map((asked, at): Question => ({ id: `${id}-${at + 1}`, text: asked.q, notes: notesFor(id, at, asked) })),
)
const projects = new Map(
  Object.entries(PROJECT_QUESTIONS).flatMap(([group, questions]) =>
    questions.map((asked, at): [ProjectQuestion, Question] => [
      asked,
      { id: `${PROJECT_ROUND.id}-${group}-${at + 1}`, text: asked.q, notes: notesFor(PROJECT_ROUND.id, at, asked) },
    ]),
  ),
)
const byId = new Map([...fixed, ...projects.values()].map((question) => [question.id, question]))

/** Null for a round that has no interviewer. */
export function roundFor(roundId: string): RoundFacts | null {
  if (roundId === PROJECT_ROUND.id) {
    return { id: roundId, label: PROJECT_ROUND.label, opening: 'Pick one project from your resume and tell me its name first.' }
  }
  const round = rounds.find(({ id }) => id === roundId)
  return round ? { id: roundId, label: round.label, opening: '' } : null
}

/** The questions of a new interview. Those in `asked` come again only when nothing else is left. */
export function drawQuestions(roundId: string, role: RoleId, asked: string[]): Question[] {
  if (roundId !== PROJECT_ROUND.id) return fixed.filter(({ id }) => id.startsWith(`${roundId}-`))
  const before = [...projects].filter(([, { id }]) => asked.includes(id)).map(([question]) => question)
  return drawProjectRound(role, before).script.map((question) => projects.get(question)!)
}

/** Null if a release has taken one of them away since the interview started. */
export function questionsById(ids: string[]): Question[] | null {
  const questions = ids.flatMap((id) => byId.get(id) ?? [])
  return questions.length === ids.length ? questions : null
}
