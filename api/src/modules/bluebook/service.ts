import type { AskAnswer, AskInput, AskSource, Company } from '@shared/contracts/bluebook'
import { and, eq, sql } from 'drizzle-orm'
import { indiaDay } from '../../day'
import type { Db } from '../../db/client'
import { aiUsage } from '../../db/schema'
import type { AskClaude } from './claude'
import { ClaudeFailure } from './failure'
import { computedAnswer } from './numbers'
import { readQuestion, searchWords, type Reading } from './question'
import { findEntries, mentions } from './search'

type LogLine = (details: object, message: string) => void

export const DAILY_LIMIT = 20
const MAX_SOURCES = 8

/** Uses up one AI question and says how many are left. Null when none were. */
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
  return DAILY_LIMIT - (row?.count ?? 0)
}

/** The part of an entry that says most about the question. */
function excerptOf(c: Company, r: Reading): string {
  const words = searchWords(r)
  if (r.metric === 'cutoff') return `CGPA cutoff: ${c.cgpaCutoff ?? 'not stated'}`
  if (r.metric === 'stipend') return `Stipend: ${c.stipend ?? 'not stated'}`
  const rounds = c.rounds.length ? `Rounds: ${c.rounds.join(', then ')}` : 'Rounds: not stated'
  if (r.metric === 'rounds' && !words.length) return rounds
  if (r.depts.length && !words.length) {
    return c.allBranches ? 'Open to all branches' : `Open to ${c.depts.join(', ')}`
  }
  const lines = [...c.feedback, rounds, c.jd]
  const best = Math.max(...lines.map((line) => mentions(line, words)))
  return best ? lines.find((line) => mentions(line, words) === best)! : lines[0]
}

const toSource = (c: Company, r: Reading): AskSource => ({
  companyId: c.id,
  name: c.name,
  role: c.role,
  edition: c.edition,
  excerpt: excerptOf(c, r),
})

export async function answerQuestion(
  db: Db,
  userId: string,
  input: AskInput,
  askClaude: AskClaude | null,
  /** When to stop waiting for Claude and send the entries, in milliseconds like `Date.now()`. */
  giveUpAt: number,
  log: { info: LogLine; error: LogLine },
): Promise<AskAnswer> {
  const reading = readQuestion(input)
  const sources = (entries: Company[]) => entries.slice(0, MAX_SOURCES).map((c) => toSource(c, reading))

  const computed = computedAnswer(reading)
  if (computed) {
    return {
      mode: 'computed',
      answer: computed.text,
      sources: sources(computed.entries),
      questionsLeftToday: await questionsLeft(db, userId),
    }
  }

  const entries = await findEntries(db, reading, MAX_SOURCES)
  const search = { mode: 'search' as const, answer: null, sources: sources(entries) }
  if (!askClaude || !entries.length) {
    return { ...search, questionsLeftToday: await questionsLeft(db, userId) }
  }

  const day = indiaDay()
  const left = await claimQuestion(db, userId, day)
  if (left === null) return { ...search, questionsLeftToday: 0 }
  try {
    const { text, tokens, sources: used } = await askClaude(input.question, entries, giveUpAt)
    log.info({ tokens }, 'Claude answered a Blue Book question')
    return { mode: 'ai', answer: text, sources: sources(used), questionsLeftToday: left }
  } catch (error) {
    if (!(error instanceof ClaudeFailure)) throw error
    log.error(error.details, `No AI answer for the Blue Book. ${error.message}`)
    // One that may have cost money still counts, or a student could send questions that fail without end.
    return { ...search, questionsLeftToday: error.mayHaveCost ? left : await returnQuestion(db, userId, day) }
  }
}
