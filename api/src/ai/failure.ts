import { APIConnectionError, APIError } from '@anthropic-ai/sdk'
import { AppError } from '../errors'

/** What went wrong. Each feature has its own sentence for the student for each of these. */
export type Why = 'off' | 'broken' | 'spent' | 'busy' | 'unreachable' | 'slow' | 'declined' | 'long' | 'halfway'

export class AiFailure extends Error {
  constructor(
    /** For whoever reads the log. It never holds what a student wrote, the reply or anything looked up. */
    message: string,
    readonly why: Why,
    /** Whether the model may have worked on it, which costs money. */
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
const WRONG_REQUEST = 'Claude refused the request. The request built in claude.ts, in this feature’s folder, is probably wrong.'

function reasonFor({ status, type, message, errorCode }: APIError): [forLog: string, why: Why] {
  // Claude has no code of its own for these two, so its words are all there is to go by.
  if (status === 402 || /credit balance is too low/i.test(message)) return [NO_CREDITS, 'spent']
  if (/reached your specified .*usage limits/i.test(message)) return [SPEND_LIMIT, 'spent']
  if (errorCode === 'enforced_spend_limit_reached') return [SPEND_LIMIT, 'spent']
  if (status === 401) return [BAD_KEY, 'broken']
  if (status === 403) return ['The Claude API key may not be used for this. Check its workspace in Claude Console.', 'broken']
  if (status === 404) return ['Claude has no model with the name in api/src/ai/claude.ts.', 'broken']
  if (status === 429) return ['Too many requests reached Claude at once. It passes by itself.', 'busy']
  // Once a reply has begun, an error comes without a status.
  if (status === 529 || type === 'overloaded_error') return ['Claude is overloaded. It passes by itself.', 'busy']
  if (status && status < 500) return [WRONG_REQUEST, 'broken']
  return [
    'Claude had an error of its own. It passes by itself. See status.claude.com.',
    status ? 'unreachable' : 'halfway',
  ]
}

type LogLine = (details: object, message: string) => void
export type Log = { info: LogLine; error: LogLine }

/** How one feature speaks of a failure. */
export type Voice = {
  /** The start of its error codes, such as `feedback` for `feedback_busy`. */
  code: string
  /** The start of the line in the log. */
  inLog: string
  /** What the student reads. Each says what happened and what to do next. */
  toStudent: Record<Why, string>
}

export const logFailure = ({ message, details }: AiFailure, log: Log, { inLog }: Voice) => log.error(details, `${inLog} ${message}`)

/** Logs why there is no reply, and gives the error for the student. Anything that isn't Claude's fault stays as it is. */
export function refusal(error: unknown, log: Log, voice: Voice): unknown {
  if (!(error instanceof AiFailure)) return error
  logFailure(error, log, voice)
  return new AppError(503, `${voice.code}_${error.why}`, voice.toStudent[error.why])
}

/** `worked`: Claude had already done something for this student when it failed. */
export function toFailure(error: unknown, { timedOut, worked }: { timedOut: boolean; worked: boolean }): AiFailure {
  if (error instanceof AiFailure) return error
  if (timedOut) return new AiFailure('Claude took too long to answer.', 'slow', true)
  if (error instanceof APIConnectionError) {
    return new AiFailure('Claude couldn’t be reached.', 'unreachable', worked)
  }
  if (error instanceof APIError) {
    const { status, type, requestID } = error
    return new AiFailure(...reasonFor(error), worked || !status, { status, type, requestID })
  }
  return new AiFailure('Claude’s reply broke off.', 'halfway', true, { type: (error as Error).name })
}
