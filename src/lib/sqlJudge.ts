import type { SqlProblem } from '@/data/sql'
import { runRemote } from './judge'

export type SqlVerdict = 'accepted' | 'wrong' | 'error' | 'timeout' | 'judge-down'

export type SqlOutcome = {
  verdict: SqlVerdict
  /** The query's own column names. SQLite prints them only when there is at least one row. */
  columns: string[]
  rows: string[][]
  /** The SQLite error text, when `verdict` is `error`. */
  message?: string
  /** Set when the judge itself failed. Never counted against the student. */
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

const SQLITE_IDS = [82]

// The judge pipes the script into the sqlite3 shell, so shell commands work. Rows need an ending of
// their own because an unnamed column takes its text from the query, line breaks included.
const ROW_END = '~#~\n'
const OUTPUT_FORMAT = '.headers on\n.separator "|" "~#~\\n"'

/** Sorted, because without `ORDER BY` a correct query may return its rows in any order. */
const sortedKey = (rows: string[][]) => JSON.stringify(rows.map((r) => JSON.stringify(r)).sort())

/** Runs the tables, their rows and the student's query as one script, and compares what it prints. */
async function runAndGrade(setup: string[], query: string, want: string[][]): Promise<SqlOutcome> {
  const raw = await runRemote(SQLITE_IDS, [...setup, OUTPUT_FORMAT, query].join('\n'))
  const nothing = { columns: [], rows: [] }
  if (raw.judgeDown) {
    const judgeDown = `${raw.judgeDown} SQL needs it. Coding problems in JavaScript still work, because they run in this browser.`
    return { ...nothing, verdict: 'judge-down', judgeDown }
  }
  if (raw.timedOut) return { ...nothing, verdict: 'timeout' }
  const message = raw.runtimeError ?? raw.compileError
  if (message !== undefined) return { ...nothing, verdict: 'error', message: message.trim() }

  const [columns = [], ...rows] = raw.stdout
    .split(ROW_END)
    .slice(0, -1)
    .map((line) => line.split('|'))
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
