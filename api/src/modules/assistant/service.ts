import type { AssistantEvent, AssistantInput, AssistantStatus, ChatTurn } from '@shared/contracts/assistant'
import { and, eq, sql } from 'drizzle-orm'
import { ROLE_MAP } from '@/data/roles'
import { COMPANIES } from '../../../data/bluebook'
import { indiaDay } from '../../day'
import type { Db } from '../../db/client'
import { aiUsage } from '../../db/schema'
import { AppError, notFound } from '../../errors'
import { converse } from './claude'
import { canRetry, ClaudeFailure, NO_KEY, TO_STUDENT } from './failure'
import type { ClaudeKey } from './key'
import { lookUp } from './tools'

type LogLine = (details: object, message: string) => void
type Log = { info: LogLine; error: LogLine }

/** 20 students using all of it every day cost under $30 a month. The sum is in infra/README.md. */
export const DAILY_LIMIT = 12
/** Bytes, since text in other scripts takes more tokens for each character. */
const MAX_HISTORY = 4500
const MAX_OLD_TURN = 1500

/** Uses up one question and says how many are left. Null when none were. */
async function claimQuestion(db: Db, userId: string, day: string): Promise<number | null> {
  // One statement, so questions sent at the same moment can't all pass the check.
  const [row] = await db
    .insert(aiUsage)
    .values({ userId, day, count: 1 })
    .onConflictDoUpdate({
      target: [aiUsage.userId, aiUsage.day],
      set: { count: sql`${aiUsage.count} + 1` },
      setWhere: sql`${aiUsage.count} < ${DAILY_LIMIT}`,
    })
    .returning({ count: aiUsage.count })
  return row ? DAILY_LIMIT - row.count : null
}

/** Gives back a question that Claude never worked on, and says how many are left. */
async function returnQuestion(db: Db, userId: string, day: string): Promise<number> {
  const [row] = await db
    .update(aiUsage)
    .set({ count: sql`${aiUsage.count} - 1` })
    .where(and(eq(aiUsage.userId, userId), eq(aiUsage.day, day)))
    .returning({ count: aiUsage.count })
  return DAILY_LIMIT - row.count
}

async function questionsLeft(db: Db, userId: string): Promise<number> {
  const [row] = await db
    .select({ count: aiUsage.count })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), eq(aiUsage.day, indiaDay())))
  // The limit may have been lowered since today's first question.
  return Math.max(0, DAILY_LIMIT - (row?.count ?? 0))
}

/** Null while there is no key. */
async function readKey(key: ClaudeKey | null, signal: AbortSignal, log: Log): Promise<string | null> {
  try {
    return (await key?.read(signal)) ?? null
  } catch (error) {
    log.error({ type: (error as Error).name }, 'No answer from the assistant. The secret with the Claude API key couldn’t be read.')
    throw signal.aborted
      ? new AppError(503, 'assistant_unreachable', TO_STUDENT.unreachable)
      : new AppError(503, 'assistant_broken', TO_STUDENT.broken)
  }
}

export async function statusFor(db: Db, userId: string, key: ClaudeKey | null, log: Log): Promise<AssistantStatus> {
  return {
    on: Boolean(await readKey(key, AbortSignal.timeout(10_000), log)),
    questionsLeftToday: await questionsLeft(db, userId),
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
  const apiKey = await readKey(key, signal, log)
  if (!apiKey) {
    log.error({}, `No answer from the assistant. ${NO_KEY}`)
    throw new AppError(503, 'assistant_off', TO_STUDENT.off)
  }
  const day = indiaDay()
  const left = await claimQuestion(db, userId, day)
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
      if (!(error instanceof ClaudeFailure)) {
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
      const questionsLeftToday = error.mayHaveCost ? left! : await returnQuestion(db, userId, day)
      yield { type: 'failed', message: error.toStudent, canRetry: canRetry(error.toStudent), questionsLeftToday }
    }
  }
  return events()
}
