import { APIConnectionError, APIError } from '@anthropic-ai/sdk'

const SEE_BOOK = 'The Blue Book page still has every entry.'

/** What the student reads. Each says what happened and what to do next. */
export const TO_STUDENT = {
  off: `The assistant isn’t switched on yet. ${SEE_BOOK}`,
  broken: `The assistant isn’t working because of a mistake on our side, and trying again won’t help until we fix it. ${SEE_BOOK}`,
  spent: `The assistant has used up its credits, so it can’t answer until they are renewed. ${SEE_BOOK}`,
  busy: 'Too many people are asking Claude at once. Wait a minute, then send your question again.',
  unreachable: 'The assistant couldn’t be reached. Wait a minute, then send your question again.',
  slow: 'This took too long, so the reply stops here. Ask about less at once, such as one company.',
  declined: 'Claude declined to answer this. Ask it another way, or ask something else about internships.',
  long: 'The reply got too long and stops here. Ask for one part of it.',
  halfway: 'The reply stopped before it was finished. Send your question again.',
}

/** The other messages ask for something else, or say that it won't help. */
export const canRetry = (toStudent: string) =>
  [TO_STUDENT.busy, TO_STUDENT.unreachable, TO_STUDENT.halfway].includes(toStudent)

export class ClaudeFailure extends Error {
  constructor(
    /** For whoever reads the log. It never holds the question, the reply or anything looked up. */
    message: string,
    readonly toStudent: string,
    /** Whether Claude may have worked on it, which costs money. */
    readonly mayHaveCost: boolean,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message)
  }
}

export const NO_KEY = 'There is no Claude API key yet. infra/README.md says how to make one and where to paste it.'
const BAD_KEY =
  'Claude refused the API key: it was deleted, has expired or was pasted wrong. Make a new one and paste it into the secret, as infra/README.md says.'
const NO_CREDITS =
  'The Claude account has no API credits left. The plan’s monthly credits come back at its next billing date. See Billing in Claude Console.'
const SPEND_LIMIT = 'The spend limit in Claude Console is reached. Raise the workspace’s limit there, or wait until next month.'
const WRONG_REQUEST = 'Claude refused the request. The request built in api/src/modules/assistant/claude.ts is probably wrong.'

function reasonFor({ status, type, message, errorCode }: APIError): [forLog: string, toStudent: string] {
  // Claude has no code of its own for these two, so its words are all there is to go by.
  if (status === 402 || /credit balance is too low/i.test(message)) return [NO_CREDITS, TO_STUDENT.spent]
  if (/reached your specified .*usage limits/i.test(message)) return [SPEND_LIMIT, TO_STUDENT.spent]
  if (errorCode === 'enforced_spend_limit_reached') return [SPEND_LIMIT, TO_STUDENT.spent]
  if (status === 401) return [BAD_KEY, TO_STUDENT.broken]
  if (status === 403) return ['The Claude API key may not be used for this. Check its workspace in Claude Console.', TO_STUDENT.broken]
  if (status === 404) return ['Claude has no model with the name in api/src/modules/assistant/claude.ts.', TO_STUDENT.broken]
  if (status === 429) return ['Too many questions reached Claude at once. It passes by itself.', TO_STUDENT.busy]
  // Once a reply has begun, an error comes without a status.
  if (status === 529 || type === 'overloaded_error') return ['Claude is overloaded. It passes by itself.', TO_STUDENT.busy]
  if (status && status < 500) return [WRONG_REQUEST, TO_STUDENT.broken]
  return [
    'Claude had an error of its own. It passes by itself. See status.claude.com.',
    status ? TO_STUDENT.unreachable : TO_STUDENT.halfway,
  ]
}

/** `worked`: Claude had already done something for this question when it failed. */
export function toFailure(error: unknown, { timedOut, worked }: { timedOut: boolean; worked: boolean }): ClaudeFailure {
  if (error instanceof ClaudeFailure) return error
  if (timedOut) return new ClaudeFailure('Claude took too long to answer.', TO_STUDENT.slow, true)
  if (error instanceof APIConnectionError) {
    return new ClaudeFailure('Claude couldn’t be reached.', TO_STUDENT.unreachable, worked)
  }
  if (error instanceof APIError) {
    const { status, type, requestID } = error
    return new ClaudeFailure(...reasonFor(error), worked || !status, { status, type, requestID })
  }
  return new ClaudeFailure('Claude’s reply broke off.', TO_STUDENT.halfway, true, { type: (error as Error).name })
}
