import { NOTES as aiml } from './aiml'
import { NOTES as consult } from './consult'
import { NOTES as core } from './core'
import { NOTES as finance } from './finance'
import { NOTES as fmcg } from './fmcg'
import { PROJECT_NOTES } from './projects'
import { NOTES as quant } from './quant'
import { NOTES as sde } from './sde'
import type { QuestionNotes } from './types'

export const ROUND_NOTES: Record<string, QuestionNotes[]> = { ...sde, ...quant, ...consult, ...finance, ...aiml, ...fmcg, ...core }

type Asked = { q: string; followUp?: string; listeningFor?: string }

/** What the interviewer knows about a question. Where nobody wrote more, it is what the question itself brings along. */
export function notesFor(roundId: string, at: number, { q, followUp, listeningFor = '' }: Asked): QuestionNotes {
  return (
    ROUND_NOTES[roundId]?.[at] ??
    PROJECT_NOTES[q] ?? { answer: listeningFor, strong: [], mistakes: [], pushOn: followUp ? [followUp] : [], hint: '' }
  )
}
