import type { SqlProblem } from '@/data/sql'
import { askEngine } from './engine'
import type { SqlResult } from './sqlite'
import sqliteWorker from './sqlite.worker?worker&url'

export type SqlVerdict = 'accepted' | 'wrong' | 'error' | 'timeout' | 'judge-down'

export type SqlOutcome = {
  verdict: SqlVerdict
  /** The query's own column names. */
  columns: string[]
  rows: (string | null)[][]
  /** The SQLite error text, when `verdict` is `error`. */
  message?: string
  /** Set when SQLite itself didn't load. Never counted against the student. */
  judgeDown?: string
}

export type SqlCheck = {
  /** Result against `schema + seed`. */
  visible: SqlOutcome
  /** Result against `schema + seed + hiddenSeed`. `null` on a plain Run. */
  hidden: SqlOutcome | null
  /** True only when every run that happened matched its expected rows. */
  solved: boolean
}

const LIMIT_MS = 6_000

/** Sorted, because without `ORDER BY` a correct query may return its rows in any order. A count of `3.0` is 3. */
const sortedKey = (rows: SqlOutcome['rows']) =>
  JSON.stringify(rows.map((r) => JSON.stringify(r.map((v) => v?.replace(/^(-?\d+)\.0$/, '$1') ?? null))).sort())

/** Runs the query in this browser, on a new database, and compares its rows with the right ones. */
async function runAndGrade(setup: string[], query: string, want: string[][]): Promise<SqlOutcome> {
  const reply = await askEngine<SqlResult>(sqliteWorker, { setup: setup.join('\n'), query }, LIMIT_MS)
  const nothing = { columns: [], rows: [] }
  if ('stopped' in reply) {
    if (reply.stopped === 'time') return { ...nothing, verdict: 'timeout' }
    if (reply.stopped === 'crash') return { ...nothing, verdict: 'error', message: 'SQLite stopped while it ran your query.' }
    const judgeDown = 'SQLite, which runs it, didn’t load. Check your connection and try again.'
    return { ...nothing, verdict: 'judge-down', judgeDown }
  }
  if ('error' in reply.answer) return { ...nothing, verdict: 'error', message: reply.answer.error }
  const { columns, rows } = reply.answer
  return { verdict: sortedKey(rows) === sortedKey(want) ? 'accepted' : 'wrong', columns, rows }
}

/** "Run": the rows the student can see. */
export async function runSql(p: SqlProblem, query: string): Promise<SqlCheck> {
  const visible = await runAndGrade([p.schema, p.seed], query, p.expected.rows)
  return { visible, hidden: null, solved: visible.verdict === 'accepted' }
}

/** "Submit": the visible rows and then, if those matched, the hidden ones as well. */
export async function submitSql(p: SqlProblem, query: string): Promise<SqlCheck> {
  const { visible } = await runSql(p, query)
  if (visible.verdict !== 'accepted') return { visible, hidden: null, solved: false }
  const hidden = await runAndGrade([p.schema, p.seed, p.hiddenSeed], query, p.hiddenExpected.rows)
  return { visible, hidden, solved: hidden.verdict === 'accepted' }
}
