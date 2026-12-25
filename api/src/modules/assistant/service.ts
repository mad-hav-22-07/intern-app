import type { AssistantEvent, AssistantInput, AssistantStatus, ChatTurn } from '@shared/contracts/assistant'
import { ROLE_MAP } from '@/data/roles'
import { COMPANIES } from '../../../data/bluebook'
import { AiFailure, NO_KEY, type Why } from '../../ai/failure'
import { readKey, type ClaudeKey } from '../../ai/key'
import { claimUse, returnUse, usesLeft } from '../../ai/usage'
import { indiaDay } from '../../day'
import type { Db } from '../../db/client'
import { AppError, notFound } from '../../errors'
import { converse } from './claude'
import { lookUp } from './tools'

type LogLine = (details: object, message: string) => void
type Log = { info: LogLine; error: LogLine }

/** 20 students using all of it every day cost under $30 a month. The sum is in infra/README.md. */
export const DAILY_LIMIT = 12
/** Bytes, since text in other scripts takes more tokens for each character. */
const MAX_HISTORY = 4500
const MAX_OLD_TURN = 1500

const SEE_BOOK = 'The Blue Book page still has every entry.'

/** What the student reads. Each says what happened and what to do next. */
export const TO_STUDENT: Record<Why, string> = {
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
const CAN_RETRY: Why[] = ['busy', 'unreachable', 'halfway']

/** Null while there is no key. */
async function keyOrRefusal(key: ClaudeKey | null, signal: AbortSignal, log: Log): Promise<string | null> {
  try {
    return await readKey(key, signal)
  } catch (error) {
    if (!(error instanceof AiFailure)) throw error
    log.error(error.details, `No answer from the assistant. ${error.message}`)
    throw new AppError(503, `assistant_${error.why}`, TO_STUDENT[error.why])
  }
}

export async function statusFor(db: Db, userId: string, key: ClaudeKey | null, log: Log): Promise<AssistantStatus> {
  return {
    on: Boolean(await keyOrRefusal(key, AbortSignal.timeout(10_000), log)),
    questionsLeftToday: await usesLeft(db, userId, 'count', DAILY_LIMIT),
  }
}

const cut = (text: string, bytes: number) => Buffer.from(text).subarray(0, bytes).toString().replace(/\uFFFD+$/, '')

/** The latest turns that fit, starting with something the student said. */
function recent(history: ChatTurn[]): ChatTurn[] {
  const kept: ChatTurn[] = []
  let used = 0
  for (const { from, text } of history.toReversed()) {
    const short = cut(text, MAX_OLD_TURN)
    used += Buffer.byteLength(short)
    if (used > MAX_HISTORY) break
    kept.unshift({ from, text: short })
  }
  const start = kept.findIndex((turn) => turn.from === 'student')
  return start < 0 ? [] : kept.slice(start)
}

const today = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'full' })

/** Everything Claude is told besides the chat. Never add anything about who is asking. */
function contextFor({ role, companyId }: AssistantInput): string {
  const company = COMPANIES.find((c) => c.id === companyId)
  if (companyId && !company) throw notFound('Blue Book entry')
  return [
    `Today is ${today.format(new Date())}.`,
    role && `The student is preparing for ${ROLE_MAP[role].label}. When they don’t name a role, they mean that one.`,
    company &&
      `They opened this chat from the ${company.edition} Blue Book entry for ${company.name}, ${company.role}. Until they name another company, they mean that one.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/** Refuses with an error before anything is sent, or gives the events of the reply. */
export async function answer(
  db: Db,
  userId: string,
  input: AssistantInput,
  key: ClaudeKey | null,
  signal: AbortSignal,
  log: Log,
): Promise<AsyncGenerator<AssistantEvent>> {
  const context = contextFor(input)
  const apiKey = await keyOrRefusal(key, signal, log)
  if (!apiKey) {
    log.error({}, `No answer from the assistant. ${NO_KEY}`)
    throw new AppError(503, 'assistant_off', TO_STUDENT.off)
  }
  const day = indiaDay()
  const left = await claimUse(db, userId, day, 'count', DAILY_LIMIT)
  if (left === null) {
    throw new AppError(429, 'daily_limit', `You’ve asked all ${DAILY_LIMIT} questions for today. You get ${DAILY_LIMIT} more after midnight.`)
  }

  const messages = [...recent(input.history), { from: 'student', text: input.question }].map(({ from, text }) => ({
    role: from === 'student' ? ('user' as const) : ('assistant' as const),
    content: text,
  }))

  async function* events(): AsyncGenerator<AssistantEvent> {
    yield { type: 'doing', text: 'Thinking' }
    try {
      const look = (name: string, input: unknown) => lookUp(db, name, input)
      const usage = yield* converse({ apiKey: apiKey!, context, messages, look, signal })
      log.info({ usage }, 'The assistant answered a question')
      yield { type: 'done', questionsLeftToday: left! }
    } catch (error) {
      if (!(error instanceof AiFailure)) {
        log.error({ err: error }, 'The assistant failed while it was looking something up')
        yield {
          type: 'failed',
          message: 'Something broke on our side. Send your question again.',
          canRetry: true,
          questionsLeftToday: left!,
        }
        return
      }
      if (error.details.status === 401) key?.forget()
      log.error(error.details, `No answer from the assistant. ${error.message}`)
      // One that may have cost money still counts, or a student could send questions that fail without end.
      const questionsLeftToday = error.mayHaveCost ? left! : await returnUse(db, userId, day, 'count', DAILY_LIMIT)
      yield { type: 'failed', message: TO_STUDENT[error.why], canRetry: CAN_RETRY.includes(error.why), questionsLeftToday }
    }
  }
  return events()
}
