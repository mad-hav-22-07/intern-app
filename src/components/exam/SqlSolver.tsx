import { useRef, useState } from 'react'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Sideways } from '@/components/ui/Sideways'
import type { SqlProblem } from '@/data/sql'
import { useWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'
import { straightQuotes } from '@/lib/straightQuotes'
import { runSql, submitSql, type SqlCheck, type SqlOutcome, type SqlVerdict } from '@/lib/sqlJudge'
import { Statement } from './Statement'
import { ResetButton, useDrafts } from './useDrafts'
import { useServiceDown } from './useServiceDown'
import { useShowBelow } from './useShowBelow'

function Sql({ children }: { children: string }) {
  return (
    <pre className="scroll-thin max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-2 px-3.5 py-3 font-mono text-2xs leading-5">
      {children}
    </pre>
  )
}

const VERDICT_LABEL: Record<Exclude<SqlVerdict, 'judge-down'>, string> = {
  accepted: 'Matches',
  wrong: 'Does not match',
  error: 'SQL error',
  timeout: 'Time limit exceeded',
}

function VerdictIcon({ v }: { v: SqlVerdict }) {
  if (v === 'accepted') return <CheckCircle2 className="size-3.5 shrink-0 text-correct" />
  return <XCircle className="size-3.5 shrink-0 text-danger" />
}

function RowsTable({ cols, rows }: { cols: string[]; rows: string[][] }) {
  if (!rows.length) return <p className="text-xs text-muted">No rows.</p>
  return (
    <Sideways className="max-h-64 overflow-auto rounded-lg border border-line">
      <table className="w-full font-mono text-2xs">
        <thead className="sticky top-0 bg-surface-2">
          <tr>
            {cols.map((c, i) => (
              <th key={i} scope="col" className="px-3 py-2 text-left font-medium text-muted">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.map((v, j) => (
                <td key={j} className="whitespace-nowrap px-3 py-1.5">
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Sideways>
  )
}

function OutcomeBlock({
  outcome,
  label,
  wanted,
}: {
  outcome: SqlOutcome
  label: string
  /** The columns of the right answer. Left out for the hidden check, which shows only its verdict. */
  wanted?: string[]
}) {
  const { verdict, columns, rows } = outcome
  if (verdict === 'judge-down') return null
  const ran = verdict === 'accepted' || verdict === 'wrong'
  return (
    <div className="space-y-2.5">
      <p className="flex items-center gap-2 text-xs">
        <VerdictIcon v={verdict} />
        <span className="font-medium">{label}</span>
        <span className="text-muted">{VERDICT_LABEL[verdict]}</span>
      </p>
      {verdict === 'error' && <Sql>{outcome.message || 'The query failed to run.'}</Sql>}
      {verdict === 'timeout' && <p className="text-xs text-muted">Your query did not finish in time.</p>}
      {ran &&
        (wanted ? (
          <>
            {rows.length > 0 && columns.length !== wanted.length && (
              <p className="text-xs text-danger">
                Your query returns {columns.length} {columns.length === 1 ? 'column' : 'columns'}. The answer has{' '}
                {wanted.length}: {wanted.join(', ')}.
              </p>
            )}
            <RowsTable cols={columns} rows={rows} />
          </>
        ) : (
          <p className="text-xs text-muted">Hidden rows show only the verdict.</p>
        ))}
    </div>
  )
}

/** SQL has no language to switch to, so this says what is left to do. */
function NotRun({ title, why, answerAt }: { title: string; why: string; answerAt: string }) {
  return (
    <div role="status" className="max-w-xl space-y-2 text-sm">
      <p className="text-base font-semibold">{title}</p>
      <p>{why}</p>
      <p>
        You can still write the query and check it by eye against the expected output {answerAt}. It stays here, and
        nothing counts against you. The{' '}
        <Link to="/practice?type=code" className="link">
          coding problems
        </Link>{' '}
        still run, in JavaScript.
      </p>
    </div>
  )
}

/** The queries stay in this browser under the owner, so leaving the page loses nothing. */
export function useSqlSolver(onSolved: (problem: SqlProblem) => void, owner: string) {
  const drafts = useDrafts(owner)
  const [checks, setChecks] = useState<Record<string, SqlCheck | null>>({})
  const [lastMode, setLastMode] = useState<Record<string, 'run' | 'submit'>>({})
  const [busy, setBusy] = useState(false)
  const token = useRef(0)

  const queryFor = (p: SqlProblem) => drafts.read(p.id) ?? p.starter

  const go = async (p: SqlProblem, mode: 'run' | 'submit') => {
    const mine = ++token.current
    setBusy(true)
    setLastMode((m) => ({ ...m, [p.id]: mode }))
    setChecks((c) => ({ ...c, [p.id]: null }))
    const check = mode === 'run' ? await runSql(p, queryFor(p)) : await submitSql(p, queryFor(p))
    if (token.current !== mine) return
    setChecks((c) => ({ ...c, [p.id]: check }))
    setBusy(false)
    if (mode === 'submit' && check.solved) onSolved(p)
  }

  return {
    queryFor,
    setQuery: (p: SqlProblem, next: string) => drafts.write(p.id, next),
    resetQuery: (p: SqlProblem) => drafts.clear(p.id),
    checks,
    busy,
    lastMode,
    run: (p: SqlProblem) => go(p, 'run'),
    submit: (p: SqlProblem) => go(p, 'submit'),
  }
}

export function SqlSolverPane({
  problem,
  solver,
  className,
}: {
  problem: SqlProblem
  solver: ReturnType<typeof useSqlSolver>
  className?: string
}) {
  const { queryFor, setQuery, resetQuery, checks, busy, lastMode, run, submit } = solver
  const check = checks[problem.id]
  const mode = lastMode[problem.id]
  const wide = useWide()
  const below = useShowBelow(problem.id, busy || check)
  const down = check?.visible.judgeDown ?? check?.hidden?.judgeDown
  const serviceDown = useServiceDown(true)
  const answerAt = wide ? 'on the left' : 'shown under Problem'

  return (
    <section className={cn('min-h-0 flex-col max-lg:overflow-y-auto max-lg:pb-(--safe-bottom)', className)}>
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-4 max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:bg-surface max-lg:px-(--edge) low:static">
        <span className="text-sm text-muted">SQLite</span>
        {queryFor(problem) !== problem.starter && <ResetButton what="query" onReset={() => resetQuery(problem)} />}
        <span className="flex-1" />
        <Button disabled={busy} onClick={() => run(problem)} className="w-24 max-sm:w-20">
          {busy && mode === 'run' ? <Loader2 aria-label="Running" className="size-4 animate-spin" /> : 'Run'}
        </Button>
        <Button variant="primary" disabled={busy} onClick={() => submit(problem)} className="w-24 max-sm:w-20">
          {busy && mode === 'submit' ? <Loader2 aria-label="Submitting" className="size-4 animate-spin" /> : 'Submit'}
        </Button>
      </div>

      <textarea
        value={queryFor(problem)}
        onChange={(e) => setQuery(problem, e.target.value)}
        onBeforeInput={straightQuotes}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-label="SQL query"
        className="scroll-thin min-h-40 flex-1 max-lg:min-h-56 max-lg:shrink-0 max-lg:leading-6 low:h-44 low:min-h-0 low:flex-none resize-none bg-surface-2 px-4 py-3 font-mono text-xs leading-5 outline-none transition-colors duration-150 focus:bg-surface"
      />

      <div
        ref={below}
        className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto border-t border-line p-4 max-lg:shrink-0 max-lg:scroll-mt-14 low:scroll-mt-0 max-lg:overflow-visible"
      >
        {busy ? (
          <p role="status" className="text-sm text-muted">
            Running your query on the judge. This can take a few seconds.
          </p>
        ) : !check && serviceDown ? (
          <NotRun
            title="SQL can’t run right now"
            why="The outside service that runs it is down. We don’t know when it will be back."
            answerAt={answerAt}
          />
        ) : !check ? (
          <p className="text-sm text-muted">
            {`Run checks the rows ${answerAt}. Submit also checks a hidden set of rows.`}
          </p>
        ) : (
          <>
            {down && (
              <NotRun
                title={check.hidden ? 'The hidden rows were not checked' : 'Your query was not run'}
                why={down}
                answerAt={answerAt}
              />
            )}
            {mode === 'submit' && !down && (
              <p className={cn('text-base font-semibold', check.solved ? 'text-correct' : 'text-danger')}>
                {check.solved ? 'Accepted' : 'Not accepted'}
              </p>
            )}
            <OutcomeBlock outcome={check.visible} label="Visible rows" wanted={problem.expected.columns} />
            {check.hidden && <OutcomeBlock outcome={check.hidden} label="Hidden rows" />}
          </>
        )}
      </div>
    </section>
  )
}

export function SqlStatement({ problem, className }: { problem: SqlProblem; className?: string }) {
  return (
    <Statement
      title={problem.title}
      difficulty={problem.difficulty}
      topics={problem.topics}
      paragraphs={problem.statement}
      hints={problem.hints}
      className={className}
    >
      <div>
        <h2 className="mb-2 text-sm font-semibold">Schema</h2>
        <Sql>{problem.schema}</Sql>
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">Rows</h2>
        <Sql>{problem.seed}</Sql>
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">Expected output</h2>
        <RowsTable cols={problem.expected.columns} rows={problem.expected.rows} />
      </div>
    </Statement>
  )
}
