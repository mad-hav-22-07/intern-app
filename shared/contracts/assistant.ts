import { z } from 'zod'
import { roleId, typedText } from './common'

export const MAX_QUESTION = 600
/** The most of one earlier message that can be sent back. A longer reply is cut. */
export const MAX_TURN = 4000
export const MAX_TURNS = 20

export const chatTurn = z.object({ from: z.enum(['student', 'assistant']), text: typedText.min(1).max(MAX_TURN) })
export type ChatTurn = z.infer<typeof chatTurn>

export const assistantInput = z.object({
  question: typedText.min(1).max(MAX_QUESTION),
  /** What was said before, oldest first. It comes from the browser, so it proves nothing. */
  history: z.array(chatTurn).max(MAX_TURNS),
  /** What the student is preparing for. */
  role: roleId.optional(),
  /** The Blue Book entry the chat was opened from. */
  companyId: z.string().max(100).optional(),
})
export type AssistantInput = z.infer<typeof assistantInput>

export const assistantStatus = z.object({
  /** False until there is a Claude key. */
  on: z.boolean(),
  questionsLeftToday: z.number().int(),
})
export type AssistantStatus = z.infer<typeof assistantStatus>

/**
 * One line each of the reply. `text` is the next piece of the answer. `done` or `failed` always
 * comes last, so a reply without either was cut off on the way.
 */
export type AssistantEvent =
  | { type: 'doing'; text: string }
  | { type: 'text'; text: string }
  | { type: 'done'; questionsLeftToday: number }
  /** `canRetry`: the same question may get an answer if it is sent again. */
  | { type: 'failed'; message: string; canRetry: boolean; questionsLeftToday: number }
