import { APIConnectionError, APIError } from '@anthropic-ai/sdk'

/** Why there is no AI answer, in words for whoever reads the log. It never holds the question or the entries. */
export class ClaudeFailure extends Error {
  constructor(
    message: string,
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
  "The Claude account has no API credits left. The plan's monthly credits come back at its next billing date. See Billing in Claude Console."
const SPEND_LIMIT = "The spend limit in Claude Console is reached. Raise the workspace's limit there, or wait until next month."

function reasonFor({ status, message, errorCode }: APIError): string {
  // Claude has no code of its own for these two, so its words are all there is to go by.
  if (status === 402 || /credit balance is too low/i.test(message)) return NO_CREDITS
  if (/reached your specified .*usage limits/i.test(message)) return SPEND_LIMIT
  if (errorCode === 'enforced_spend_limit_reached') return SPEND_LIMIT
  if (status === 401) return BAD_KEY
  if (status === 403) return 'The Claude API key may not be used for this. Check its workspace in Claude Console.'
  if (status === 404) return 'Claude has no model with the name in api/src/modules/bluebook/claude.ts.'
  if (status === 429) return 'Too many questions reached Claude at once. It passes by itself.'
  if (status === 529) return 'Claude is overloaded. It passes by itself.'
  if (status && status >= 500) return 'Claude had an error of its own. It passes by itself. See status.claude.com.'
  return 'Claude refused the request. The request built in api/src/modules/bluebook/claude.ts is probably wrong.'
}

export function toFailure(error: unknown, timedOut: boolean): ClaudeFailure {
  if (error instanceof ClaudeFailure) return error
  if (timedOut) return new ClaudeFailure('Claude took too long to answer.', true)
  if (error instanceof APIConnectionError) return new ClaudeFailure("Claude couldn't be reached.", false)
  if (error instanceof APIError && error.status) {
    const { status, type, requestID } = error
    return new ClaudeFailure(reasonFor(error), false, { status, type, requestID })
  }
  return new ClaudeFailure('Asking Claude failed in a way nobody planned for.', true, { type: (error as Error).name })
}
