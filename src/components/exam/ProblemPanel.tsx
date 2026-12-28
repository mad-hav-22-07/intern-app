import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { Progress } from '@/components/ui/Progress'
import { Tabs } from '@/components/ui/Tabs'
import type { CodingProblem } from '@/data/coding'
import { useWide } from '@/hooks/useWide'
import {
  CPP_STANDARDS,
  DEFAULT_CPP_STANDARD,
  LANGS,
  NEED_SERVICE,
  RUN_HERE,
  fmtArg,
  fmtMicros,
  isLocal,
  starterFor,
  type Case,
  type CppStandard,
  type Lang,
} from '@/lib/harness'
import { runCases, type CaseOutcome, type RunReport, type Verdict } from '@/lib/judge'
import { DOWNLOAD_MB, pythonStage, watchPython, whyNoPython } from '@/lib/python'
import { cn } from '@/lib/cn'
import { CodeEditor } from './CodeEditor'
import { Statement } from './Statement'
import { draftKey, ResetButton, type Drafts } from './useDrafts'
import { useServiceDown } from './useServiceDown'
import { useShowBelow } from './useShowBelow'

// Shared by practice and the proctored round, which differ only in the frame around this.

const VERDICT_LABEL: Record<Verdict, string> = {
  pending: 'Queued',
  running: 'Running',
  accepted: 'Accepted',
  ran: 'Finished',
  wrong: 'Wrong answer',
  error: 'Runtime error',
  timeout: 'Time limit exceeded',
  skipped: 'Not run',
  'judge-down': 'Judge unavailable',
}

function VerdictIcon({ v }: { v: Verdict }) {
  if (v === 'pending' || v === 'skipped') return <span className="size-3.5 shrink-0 rounded-full border border-muted/60" />
  if (v === 'ran') return <span className="size-3.5 shrink-0 rounded-full bg-muted/30" />
  if (v === 'running') return <Loader2 className="size-3.5 shrink-0 animate-spin text-muted" />
  if (v === 'accepted') return <CheckCircle2 className="size-3.5 shrink-0 text-correct" />
  if (v === 'judge-down') return <AlertTriangle className="size-3.5 shrink-0 text-warn" />
  return <XCircle className="size-3.5 shrink-0 text-danger" />
}

/** A value as the judge sees it. */
export function Val({ children, tone, wrap }: { children: string; tone?: 'good' | 'bad'; wrap?: boolean }) {
  return (
    <pre
      className={cn(
        'scroll-thin max-h-32 overflow-auto rounded-lg border bg-surface-2 px-3 py-2 font-mono text-2xs leading-5',
        wrap ? 'whitespace-pre-wrap' : 'whitespace-pre',
        tone === 'good' ? 'border-correct/30' : tone === 'bad' ? 'border-danger/30' : 'border-line',
      )}
    >
      {children || ' '}
    </pre>
  )
}

type Panel = {
  mode: 'run' | 'submit'
  running: boolean
  report: RunReport | null
  /** What was run. For Run, these may be cases the student edited. */
  cases: Case[]
}

/** What was sent to the judge, which may differ from the editor by the time it answers. */
export type Attempt = { lang: Lang; code: string; cppStandard: CppStandard; sentAt: number }

const codeKey = (problemId: string, lang: Lang) => `${problemId}:${lang}`

/** Counts only cases with a known answer, so a student's own input is neither passed nor failed. */
export function score(r: RunReport) {
  const judged = r.cases.filter((c) => c.compared)
  return { passed: judged.filter((c) => c.verdict === 'accepted').length, total: judged.length }
}

const toEditable = (p: CodingProblem) =>
  p.cases.filter((c) => !c.hidden).map((c) => c.args.map((a) => JSON.stringify(a)))

const isBad = (c: CaseOutcome) => c.verdict !== 'accepted' && c.verdict !== 'ran'

function headlineOf(report: RunReport, mode: Panel['mode']) {
  if (report.judgeDown) return 'Your code was not run'
  if (report.compileError) return 'Compile error'
  const bad = report.cases.find(isBad)
  if (bad) return VERDICT_LABEL[bad.verdict]
  if (!score(report).total) return 'Finished'
  return mode === 'submit' ? 'Accepted' : 'All examples passed'
}

/** For a screen reader: the result is far from the button they pressed. */
function spoken(report: RunReport, mode: Panel['mode']) {
  const { passed, total } = score(report)
  const ran = !report.judgeDown && !report.compileError && total > 0
  return `${headlineOf(report, mode)}.${ran ? ` ${passed} of ${total} cases passed.` : ''}`
}

function ResultPanel({
  report,
  mode,
  params,
  inRound,
  onSwitch,
}: {
  report: RunReport
  mode: 'run' | 'submit'
  params: string[]
  inRound?: boolean
  /** To JavaScript, which always runs. */
  onSwitch: () => void
}) {
  const { passed, total } = score(report)
  const firstBad = report.cases.findIndex(isBad)
  const allGood = firstBad < 0
  const totalUs = report.cases.reduce((n, c) => n + c.us, 0)

  if (report.judgeDown) {
    return (
      <div className="max-w-xl">
        <p className="text-base font-semibold">Your code was not run</p>
        <p className="mt-1 text-sm leading-relaxed">{report.judgeDown}</p>
        <p className="mt-1 text-sm text-muted">
          {inRound && mode === 'submit'
            ? 'Your code is kept, but this round has no score until it is judged. If you submit this problem in JavaScript instead, that is judged now.'
            : 'This does not count against you, and what you wrote stays here.'}
        </p>
        <Button size="sm" className="mt-3" onClick={onSwitch}>
          Switch to JavaScript
        </Button>
      </div>
    )
  }

  if (report.compileError) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-semibold text-danger">Compile error</p>
        <Val tone="bad">{report.compileError}</Val>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-baseline gap-3">
        <p className={cn('text-base font-semibold', allGood ? 'text-correct' : 'text-danger')}>{headlineOf(report, mode)}</p>
        <p className="text-xs tabular-nums text-muted">
          {total > 0 ? `${passed} of ${total} cases passed` : `${report.cases.length} of your own cases`}
          {' · '}
          {fmtMicros(totalUs)}
        </p>
      </div>

      {report.stdout && (
        <div>
          <FieldName>Printed output</FieldName>
          <Val>{report.stdout}</Val>
        </div>
      )}

      <div className="divide-y divide-line border-y border-line">
        {report.cases.map((c, i) => (
          <CaseRow
            key={i}
            n={i + 1}
            c={c}
            params={params}
            defaultOpen={i === firstBad || (allGood && report.cases.length <= 3)}
          />
        ))}
      </div>
    </div>
  )
}

function FieldName({ children }: { children: ReactNode }) {
  return <p className="mb-1 text-2xs font-medium text-muted">{children}</p>
}

function CaseRow({
  n,
  c,
  params,
  defaultOpen,
}: {
  n: number
  c: CaseOutcome
  params: string[]
  defaultOpen: boolean
}) {
  const showExpected = c.compared && !c.hidden
  return (
    <details open={defaultOpen}>
      <summary className="flex list-none items-center gap-2.5 py-2.5 text-xs">
        <VerdictIcon v={c.verdict} />
        <span className="font-medium">
          {c.hidden ? 'Hidden case' : 'Case'} {n}
        </span>
        {!c.compared && !c.hidden && <span className="text-muted">your input</span>}
        <span className="flex-1" />
        <span className="text-muted">{VERDICT_LABEL[c.verdict]}</span>
        {c.us > 0 && <span className="tabular-nums text-muted">{fmtMicros(c.us)}</span>}
      </summary>

      <div className="space-y-3 pb-4">
        {c.hidden ? (
          <p className="text-xs text-muted">Hidden cases show only the verdict.</p>
        ) : (
          <div>
            <FieldName>Input</FieldName>
            <Val>{params.map((p, j) => `${p} = ${fmtArg(c.args[j])}`).join('\n')}</Val>
          </div>
        )}

        {c.verdict !== 'skipped' && (
          <div className={cn('grid gap-3', showExpected && 'grid-cols-2')}>
            <div>
              <FieldName>Your output</FieldName>
              <Val tone={c.verdict === 'accepted' ? 'good' : c.output ? 'bad' : undefined}>{c.output}</Val>
            </div>
            {showExpected && (
              <div>
                <FieldName>Expected</FieldName>
                <Val>{c.expected}</Val>
              </div>
            )}
          </div>
        )}

        {c.message && (
          <div>
            <FieldName>{c.verdict === 'timeout' ? 'Time limit' : 'Error'}</FieldName>
            <Val tone="bad" wrap>{c.message}</Val>
          </div>
        )}
      </div>
    </details>
  )
}

/** The first run in Python downloads it, which can take a minute on a slow connection. */
export function PythonWait() {
  const stage = useSyncExternalStore(watchPython, pythonStage)
  if (stage.at === 'run') return <p role="status" className="text-sm text-muted">Running your code.</p>
  if (stage.at === 'start') return <p role="status" className="text-sm text-muted">Starting Python. On a phone this can take several seconds.</p>
  return (
    <div className="max-w-xl space-y-2 text-sm">
      <p role="status" className="font-semibold">Downloading Python</p>
      <div role="progressbar" aria-label="Python downloaded" aria-valuenow={stage.percent}>
        <Progress value={stage.percent} />
      </div>
      <p className="tabular-nums">
        {stage.percent}% of {DOWNLOAD_MB} MB
      </p>
      <p className="text-muted">
        Your code runs when this is done, and stays as you wrote it. This browser keeps the download, so the next runs
        start quickly.
      </p>
    </div>
  )
}

const LANG_GROUPS = [
  ['Run in this browser', LANGS.filter((l) => isLocal(l.id))],
  ['Need an outside service, which may be down', LANGS.filter((l) => !isLocal(l.id))],
] as const

const langKey = (owner: string) => `ipd.lang.${owner}`

/** JavaScript for a new student: it runs at once, and a slow phone needs about half a minute or more to get Python going. */
function firstLang(owner: string): Lang {
  const saved = localStorage.getItem(langKey(owner))
  const picked = LANGS.find((l) => l.id === saved)
  if (picked) return picked.id
  // Editors used to open in Python, so someone who wrote Python then may never have picked it.
  const wrotePython = Object.keys(localStorage).some((k) => k.startsWith(draftKey(owner, '')) && k.endsWith(':python'))
  return wrotePython ? 'python' : 'javascript'
}

/** Held by the caller, so switching problems in a round loses nothing. The owner's language is remembered. */
export function useSolver(
  onSubmitted: (problem: CodingProblem, report: RunReport, attempt: Attempt) => void,
  owner: string,
  drafts: Drafts,
) {
  const [lang, setLang] = useState<Lang>(() => firstLang(owner))
  // A compiler flag, not a language, so changing it must keep the same code.
  const [cppStandard, setCppStandard] = useState<CppStandard>(DEFAULT_CPP_STANDARD)
  const [panels, setPanels] = useState<Record<string, Panel>>({})
  const [edits, setEdits] = useState<Record<string, string[][]>>({})
  const [busy, setBusy] = useState<Panel['mode'] | null>(null)
  /** The last one sent to the judge, whether or not it has answered. */
  const [sent, setSent] = useState<{ problemId: string; attempt: Attempt } | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [bottomTab, setBottomTab] = useState<'testcase' | 'result'>('testcase')
  const token = useRef(0)

  useEffect(() => () => { token.current++ }, [])

  const codeFor = (p: CodingProblem) => drafts.read(codeKey(p.id, lang)) ?? starterFor(p, lang)

  const pickLang = (next: Lang) => {
    setLang(next)
    localStorage.setItem(langKey(owner), next)
  }

  const execute = async (p: CodingProblem, mode: Panel['mode']) => {
    let cases: Case[]

    if (mode === 'submit') {
      cases = p.cases
    } else {
      const original = toEditable(p)
      const rows = edits[p.id] ?? original
      try {
        cases = rows.map((row, i) => {
          const args = row.map((raw, j) => {
            try {
              return JSON.parse(raw)
            } catch {
              throw new Error(`Case ${i + 1}, ${p.signature.params[j].name}: not valid JSON`)
            }
          })
          // Only an untouched case still has a known answer to compare against.
          const untouched = row.every((raw, j) => raw === original[i]?.[j])
          return { args, expected: untouched ? p.cases[i].expected : undefined }
        })
      } catch (err) {
        setEditError(err instanceof Error ? err.message : String(err))
        setBottomTab('testcase')
        return
      }
      setEditError(null)
    }

    const mine = ++token.current
    const attempt: Attempt = { lang, code: codeFor(p), cppStandard, sentAt: Date.now() }
    setBusy(mode)
    setSent({ problemId: p.id, attempt })
    setBottomTab('result')
    setPanels((s) => ({ ...s, [p.id]: { mode, running: true, report: null, cases } }))

    const report = await runCases(lang, attempt.code, p.signature, cases, cppStandard)
    if (token.current !== mine) return

    setPanels((s) => ({ ...s, [p.id]: { mode, running: false, report, cases } }))
    setBusy(null)
    if (mode === 'submit') onSubmitted(p, report, attempt)
  }

  const cancel = () => {
    token.current++
    setBusy(null)
  }

  return {
    lang, setLang: pickLang,
    cppStandard, setCppStandard,
    codeFor,
    setCode: (p: CodingProblem, next: string) => drafts.write(codeKey(p.id, lang), next),
    resetCode: (p: CodingProblem) => drafts.clear(codeKey(p.id, lang)),
    panels, edits, setEdits,
    busy, sent, editError, setEditError,
    bottomTab, setBottomTab,
    execute, cancel,
  }
}

type Solver = ReturnType<typeof useSolver>

/** Language, editor, test cases and results. */
export function SolverPane({
  problem,
  solver,
  inRound,
  blockPaste,
  onBlockedPaste,
  className,
}: {
  problem: CodingProblem
  solver: Solver
  /** A submission in a timed round waits for the service, and the round's score with it. */
  inRound?: boolean
  blockPaste?: boolean
  onBlockedPaste?: () => void
  className?: string
}) {
  const { lang, setLang, cppStandard, setCppStandard, codeFor, setCode, resetCode, panels, edits,
          setEdits, busy, editError, setEditError, bottomTab, setBottomTab, execute } = solver
  const panel = panels[problem.id] ?? null
  const myEdits = edits[problem.id] ?? toEditable(problem)
  const [openCase, setOpenCase] = useState(0)
  const sig = problem.signature
  const code = codeFor(problem)
  const wide = useWide()
  const below = useShowBelow(problem.id, editError ?? panel)
  const picker = useRef<HTMLDivElement>(null)
  const label = LANGS.find((l) => l.id === lang)!.label
  const down = useServiceDown(!isLocal(lang))
  const noPython = lang === 'python' ? whyNoPython() : null
  // The result says the same, and why.
  const saysSoBelow = bottomTab === 'result' && !!panel?.report?.judgeDown

  const toJavaScript = () => {
    setLang('javascript')
    setBottomTab('testcase')
    // The button that was pressed is gone now.
    picker.current!.querySelector('select')!.focus()
  }

  // The next problem may have fewer cases than the one that was open.
  useEffect(() => {
    if (openCase >= myEdits.length) setOpenCase(0)
  }, [problem.id, myEdits.length, openCase])

  const hasOptions = lang === 'cpp' || code !== starterFor(problem, lang)
  const options = (
    <>
      {lang === 'cpp' && (
        <div className="w-28">
          <Select
            value={cppStandard}
            onChange={(e) => setCppStandard(e.target.value as CppStandard)}
            aria-label="C++ standard"
          >
            {CPP_STANDARDS.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </Select>
        </div>
      )}
      {code !== starterFor(problem, lang) && <ResetButton what="code" onReset={() => resetCode(problem)} />}
    </>
  )

  return (
    <section className={cn('min-h-0 flex-col max-lg:overflow-y-auto max-lg:pb-(--safe-bottom)', className)}>
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-4 max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:bg-surface max-lg:px-(--edge) low:static">
        <div ref={picker} className="w-36 max-sm:w-auto max-sm:flex-1">
          <Select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label="Language">
            {LANG_GROUPS.map(([title, langs]) => (
              <optgroup key={title} label={title}>
                {langs.map((l) => (
                  <option key={l.id} value={l.id}>{l.label}</option>
                ))}
              </optgroup>
            ))}
          </Select>
        </div>

        {wide && options}
        <span className="flex-1 max-sm:hidden" />

        <Button disabled={busy !== null} onClick={() => execute(problem, 'run')} className="w-24 max-sm:w-20">
          {busy && panel?.mode === 'run' ? <Loader2 aria-label="Running" className="size-4 animate-spin" /> : 'Run'}
        </Button>
        <Button variant="primary" disabled={busy !== null} onClick={() => execute(problem, 'submit')} className="w-24 max-sm:w-20">
          {busy && panel?.mode === 'submit' ? <Loader2 aria-label="Submitting" className="size-4 animate-spin" /> : 'Submit'}
        </Button>
      </div>

      <CodeEditor
        value={code}
        onChange={(next) => setCode(problem, next)}
        lang={lang}
        blockPaste={blockPaste}
        onBlockedPaste={onBlockedPaste}
        className="min-h-0 flex-1 max-lg:min-h-72 max-lg:shrink-0 low:h-44 low:min-h-0 low:flex-none"
      />
      {/* Above the code there is no room for these on a phone, and appearing there would move it under their finger. */}
      {!wide && hasOptions && (
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-(--edge) py-1.5">{options}</div>
      )}

      {(down || noPython) && !saysSoBelow && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-between gap-4 border-t border-line px-4 py-3 max-lg:px-(--edge) max-sm:flex-col max-sm:items-start max-sm:gap-3"
        >
          <p className="max-w-prose text-sm">
            <span className="font-semibold">{label} can’t run {noPython ? 'here' : 'right now'}.</span>{' '}
            {noPython
              ? `${noPython} JavaScript works`
              : `The outside service that runs ${NEED_SERVICE} is down. ${RUN_HERE} work`}
            , and your {label} code stays here.
          </p>
          <Button size="sm" className="shrink-0" onClick={toJavaScript}>
            Switch to JavaScript
          </Button>
        </div>
      )}

      <div ref={below} className="flex h-2/5 min-h-48 shrink-0 flex-col border-t border-line max-lg:h-auto max-lg:scroll-mt-14 low:scroll-mt-0">
        <p aria-live="polite" className="sr-only">{panel?.report && spoken(panel.report, panel.mode)}</p>
        <div className="shrink-0 px-4 pt-3">
          <Tabs
            size="sm"
            label="Below the editor"
            value={bottomTab}
            onChange={setBottomTab}
            items={[
              { value: 'testcase', label: 'Test cases' },
              { value: 'result', label: 'Result' },
            ]}
          />
        </div>

        <div tabIndex={-1} className="scroll-thin min-h-0 flex-1 overflow-y-auto p-4 outline-none">
          {bottomTab === 'testcase' ? (
            <div className="space-y-3">
              <div className="flex items-center gap-1">
                {myEdits.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={openCase === i}
                    onClick={() => setOpenCase(i)}
                    className={cn(
                      'rounded-lg px-2.5 py-1 text-xs transition-colors duration-150',
                      openCase === i ? 'bg-accent-soft font-medium text-ink' : 'text-muted hover:text-ink',
                    )}
                  >
                    Case {i + 1}
                  </button>
                ))}
                <span className="flex-1" />
                {edits[problem.id] && (
                  <button
                    type="button"
                    onClick={() => {
                      setEdits((e) => {
                        const next = { ...e }
                        delete next[problem.id]
                        return next
                      })
                      setEditError(null)
                    }}
                    className="text-xs text-muted hover:text-ink"
                  >
                    Reset cases
                  </button>
                )}
              </div>

              {sig.params.map((p, j) => (
                <label key={p.name} className="block">
                  <span className="mb-1 block font-mono text-2xs text-muted">{p.name}</span>
                  <input
                    value={myEdits[openCase]?.[j] ?? ''}
                    onChange={(e) => {
                      const v = e.target.value
                      setEditError(null)
                      setEdits((s) => {
                        const rows = (s[problem.id] ?? toEditable(problem)).map((r) => r.slice())
                        rows[openCase][j] = v
                        return { ...s, [problem.id]: rows }
                      })
                    }}
                    spellCheck={false}
                    className="h-9 w-full rounded-lg border border-line px-3 font-mono text-2xs"
                  />
                </label>
              ))}

              {editError ? (
                <p role="alert" className="text-xs text-danger">{editError}</p>
              ) : (
                <p className="text-xs text-muted">
                  Edit a value to run your own input. Submit always uses the original cases and the hidden ones.
                </p>
              )}
            </div>
          ) : !panel ? (
            <p className="text-sm text-muted">Run checks the examples. Submit also checks the hidden cases.</p>
          ) : panel.running && lang === 'python' ? (
            <PythonWait />
          ) : panel.running ? (
            <p role="status" className="text-sm text-muted">
              {isLocal(lang) ? 'Running your code.' : 'Running your code on the judge. This can take a few seconds.'}
            </p>
          ) : (
            <ResultPanel
              report={panel.report!}
              mode={panel.mode}
              params={sig.params.map((p) => p.name)}
              inRound={inRound}
              onSwitch={toJavaScript}
            />
          )}
        </div>
      </div>
    </section>
  )
}

export function ProblemStatement({
  problem,
  index,
  className,
}: {
  problem: CodingProblem
  /** Shown before the title in a round, where problems are numbered. */
  index?: number
  className?: string
}) {
  const params = problem.signature.params

  return (
    <Statement
      title={index === undefined ? problem.title : `${index}. ${problem.title}`}
      difficulty={problem.difficulty}
      topics={problem.topics}
      paragraphs={problem.statement}
      hints={problem.hints}
      className={className}
    >
      {problem.cases
        .filter((c) => !c.hidden)
        .map((c, i) => (
          <div key={i}>
            <h2 className="text-sm font-semibold">Example {i + 1}</h2>
            <dl className="mt-2 grid grid-cols-[4rem_1fr] gap-y-1 rounded-lg bg-surface-2 px-3.5 py-3 text-2xs leading-5">
              <dt className="text-muted">Input</dt>
              <dd className="break-all font-mono">
                {params.map((p, j) => `${p.name} = ${fmtArg(c.args[j])}`).join(', ')}
              </dd>
              <dt className="text-muted">Output</dt>
              <dd className="break-all font-mono">{fmtArg(c.expected)}</dd>
            </dl>
            {c.note && <p className="mt-2 text-xs text-muted">{c.note}</p>}
          </div>
        ))}

      <div>
        <h2 className="text-sm font-semibold">Constraints</h2>
        <ul className="mt-2 list-disc space-y-1 pl-4 marker:text-muted">
          {problem.constraints.map((c) => (
            <li key={c} className="font-mono text-2xs leading-5">
              {c}
            </li>
          ))}
        </ul>
      </div>
    </Statement>
  )
}
