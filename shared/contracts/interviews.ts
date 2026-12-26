import { z } from 'zod'
import { canBeSeen, roleId, typedText, uuid } from './common'
import { feedbackPart, feedbackProblem } from './feedback'

export const INTERVIEWS_A_DAY = 2
export const MAX_FOLLOW_UPS = 2
/** Five questions, the most a round has, each with its follow-ups. */
export const MAX_EXCHANGES = 5 * (1 + MAX_FOLLOW_UPS)
/** About 500 words. */
export const MAX_SPOKEN = 3000
/** The server never sends a longer line or hint, because the browser has to send them back. */
export const MAX_LINE = 1200
export const MAX_HINT = 600

export const interviewStatus = z.object({
  /** False until there is a model to ask. */
  on: z.boolean(),
  /** One is used up by Claude's first reply, not by opening a round. */
  interviewsLeftToday: z.number().int(),
})
export type InterviewStatus = z.infer<typeof interviewStatus>

export const interviewStart = z.object({
  /** An id from `ROUNDS`, or `projects`. Not `q-mental`, which needs no interviewer. */
  roundId: z.string().max(100),
  /** Decides the questions of the project round. */
  role: roleId,
})
export type InterviewStart = z.infer<typeof interviewStart>

export const startedInterview = z.object({
  interviewId: uuid,
  /** The interviewer's first line, with the first question in it. */
  opening: z.string(),
  /** How many questions the round has, without follow-ups. */
  questions: z.number().int(),
})
export type StartedInterview = z.infer<typeof startedInterview>

/** One line of the interviewer and what the student said to it. All of it comes from the browser, so it proves nothing. */
export const interviewExchange = z.object({
  asked: typedText.min(1).max(MAX_LINE),
  /** Null if the student took none. */
  hint: typedText.max(MAX_HINT).nullable(),
  answer: typedText.max(MAX_SPOKEN).refine(canBeSeen, 'Write your answer first.'),
})
export type InterviewExchange = z.infer<typeof interviewExchange>

/**
 * Everything said so far, oldest first. For a turn, the last one holds the new answer. The server matches
 * how many there are with its own count, so a turn whose reply got lost can be sent again as it was.
 */
export const interviewSoFar = z.object({ exchanges: z.array(interviewExchange).min(1).max(MAX_EXCHANGES) })
export type InterviewSoFar = z.infer<typeof interviewSoFar>

export const hintInput = z.object({
  /** Those already answered. */
  exchanges: z.array(interviewExchange).max(MAX_EXCHANGES - 1),
  /** The line the student is stuck on. */
  asked: typedText.min(1).max(MAX_LINE),
})
export type HintInput = z.infer<typeof hintInput>

export const hintReply = z.object({ hint: z.string() })
export type HintReply = z.infer<typeof hintReply>

/** What can go wrong, and what the page can offer then. `failed` events and refusals use the same codes. */
export const INTERVIEW_ERRORS = {
  /** `INTERVIEWS_OPEN` is false. Only a page opened before that can still ask. */
  interview_closed: 'nothing',
  /** There is no key, it is refused, or the credits are used up. */
  interview_off: 'fixed questions',
  interview_broken: 'fixed questions',
  interview_spent: 'fixed questions',
  daily_limit: 'fixed questions',
  interview_busy: 'send again later',
  interview_unreachable: 'send again later',
  /** The last request for this interview is still being worked on. */
  interview_in_progress: 'send again later',
  interview_slow: 'send again',
  interview_halfway: 'send again',
  interview_long: 'send again',
  /** Claude refused to reply to what was written. */
  interview_declined: 'change the answer',
  /** The ceiling on turns and hints is reached, or this answer makes the conversation too long. */
  interview_full: 'review',
  /** The round is finished, or its review was asked for. */
  interview_over: 'review',
  interview_reviews_used: 'new interview',
  /** The conversation doesn't fit the server's count, as when it went on in another tab. */
  interview_out_of_step: 'new interview',
  /** We don't have this interview, or it is another student's. */
  not_found: 'new interview',
} as const
export type InterviewErrorCode = keyof typeof INTERVIEW_ERRORS

/** What the interviewer's next line is about. */
export type InterviewPlace = {
  /** From 1. */
  question: number
  /** 0 for the question itself, then 1 or 2. */
  followUp: number
}

/**
 * One line each of the reply to a turn. `text` is the next piece of what the interviewer says. `done` or
 * `failed` always comes last. Without a `done` the turn doesn't count, so drop its text and send it again.
 */
export type InterviewEvent =
  | { type: 'text'; text: string }
  /** `next` is null when the round is over and only the review is left. */
  | { type: 'done'; next: InterviewPlace | null }
  | { type: 'failed'; code: InterviewErrorCode; message: string }

/** `quote` is in the student's own words, exactly as typed. Null when the problem is something that isn't there. */
export const interviewProblem = feedbackProblem.pick({ quote: true, wrong: true, why: true, fix: true })
export type InterviewProblem = z.infer<typeof interviewProblem>

export const reviewedQuestion = z.object({
  /** From 1. */
  question: z.number().int(),
  text: z.string(),
  state: feedbackPart.shape.state,
  /** Worst first. Covers the answers to the follow-ups too. Empty for a good answer. */
  problems: z.array(interviewProblem),
  /** Written by us in advance: the right answer, or what a good one contains. */
  goodAnswer: z.string(),
})
export type ReviewedQuestion = z.infer<typeof reviewedQuestion>

export const interviewReview = z.object({
  /** How it went, in one sentence. */
  standing: z.string(),
  /** Only those with an answer, so an interview that ended early has fewer. */
  questions: z.array(reviewedQuestion),
  /** Often empty. */
  works: z.array(z.object({ question: z.number().int(), quote: z.string(), why: z.string() })),
  /** The one thing to practise next. */
  next: z.string(),
})
export type InterviewReview = z.infer<typeof interviewReview>
