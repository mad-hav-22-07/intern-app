import { use, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { useDrafts } from '@/components/exam/useDrafts'
import { useTimeLeft } from '@/components/exam/useTimeLeft'
import { AnswerBox, type AnswerBoxHandle } from '@/components/feedback/AnswerBox'
import { CaseFeedback } from '@/components/feedback/CaseFeedback'
import { CheckAnswer } from '@/components/feedback/CheckAnswer'
import { marksIn } from '@/components/feedback/marks'
import { NoProblem } from '@/components/study/NoProblem'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonClass } from '@/components/ui/Button'
import { Tick } from '@/components/ui/Field'
import { BackLink, PageHeader } from '@/components/ui/Page'
import { Sideways } from '@/components/ui/Sideways'
import { Td, Th } from '@/components/ui/Table'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { CASES, caseTexts, type CaseTable, type PracticeCase as Case } from '@/data/cases'
import { useFeedback } from '@/hooks/useFeedback'
import { cn } from '@/lib/cn'
import { useNoInterruptions } from '@/lib/onClock'
import { linksAround } from '@/lib/practiceTopics'
import { clock } from '@/lib/time'

/** Numbers go on the right so their digits line up. A table with any sentence in it stays on the left. */
const isNumeric = (table: CaseTable) =>
  table.rows.every(([, ...values]) => values.every((value) => /^[₹\d]/.test(value) && value.length <= 20))

/** Stops a line from ending between an amount and its unit, or just before a result. */
const keepTogether = (text: string) => text.replace(/([=≈]) | (?=lakh|crore)/g, '$1\u00a0')

function DataTable({ table }: { table: CaseTable }) {
  const value = cn('pl-6 max-sm:pl-4', isNumeric(table) && 'text-right tabular-nums')
  return (
    <Sideways>
      <table className={cn('w-full text-left text-sm', !table.head && 'border-t border-line')}>
        {table.head && (
          <thead>
            <tr>
              {table.head.map((label, i) =>
                label ? <Th key={i} className={cn(i > 0 && value)}>{label}</Th> : <td key={i} className="border-b border-line" />,
              )}
            </tr>
          </thead>
        )}
        <tbody>
          {table.rows.map(([label, ...values]) => (
            <tr key={label} className={cn('align-top', isNumeric(table) && 'whitespace-nowrap max-sm:[&>th]:whitespace-normal')}>
              <th scope="row" className="border-b border-line-soft py-3 font-normal [tr:last-child>&]:border-b-0">{label}</th>
              {values.map((text, i) => <Td key={i} className={value}>{text}</Td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Sideways>
  )
}

function TimeLeft({ minutes }: { minutes: number }) {
  // Once time is up nothing is on the clock, though the page still says so.
  const [isUp, setIsUp] = useState(false)
  const seconds = useTimeLeft(minutes, !isUp)
  if (seconds === 0 && !isUp) setIsUp(true)
  return (
    <div className="text-xs font-medium tabular-nums">
      {seconds > 0 && <p role="timer">{clock(seconds)} left</p>}
      <p role="status">{seconds === 0 && 'Time is up'}</p>
    </div>
  )
}

function CasePage({ item }: { item: Case }) {
  const { id, title, kind, difficulty, minutes } = item
  const { profile, done, toggleDone } = useApp()
  const { role } = useRole()
  const { listHref, nextHref } = linksAround(id, role?.id)
  const { prompt, tables, followUps, solution, mistakes } = use(caseTexts(kind))[id]
  const drafts = useDrafts(profile.rollNo)
  const [timing, setTiming] = useState(false)
  /** Follow-up questions opened so far. One more than there are means the solution is open too. */
  const [opened, setOpened] = useState(0)
  const [answersShown, setAnswersShown] = useState<number[]>([])
  const isDone = done.includes(id)
  const solutionOpen = opened > followUps.length

  const answer = drafts.read(id) ?? ''
  const feedback = useFeedback(id)
  const { checked, checking, canCheck } = feedback
  useNoInterruptions(checking)
  const upToDate = checked?.answer.trim() === answer.trim()
  const marks = marksIn(answer, checked?.feedback.problems.map(({ quote }) => quote) ?? [])
  /** Only one button on the page stands out: checking the answer first, then going on. */
  const checkIsNext = canCheck && !checking && !upToDate && !solutionOpen
  const answerBox = useRef<AnswerBoxHandle>(null)
  const feedbackHeading = useRef<HTMLHeadingElement>(null)

  const newest = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (opened) newest.current?.focus()
  }, [opened])

  const answerWord = (i: number) => (answersShown.includes(i) ? 'Hide the answer' : 'Show a good answer')
  const toggleAnswer = (i: number) =>
    setAnswersShown((all) => (all.includes(i) ? all.filter((n) => n !== i) : [...all, i]))

  return (
    <>
      <BackLink to={listHref}>Practice</BackLink>
      <PageHeader
        title={title}
        sub={`${kind} · ${difficulty} · ${minutes} minutes`}
        actions={
          isDone && (
            <Badge tone="correct">
              <Check className="size-3" /> Done
            </Badge>
          )
        }
      />

      <div className="grid items-start gap-x-10 gap-y-10 max-lg:grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr]">
        <section>
          <p className="text-base leading-relaxed">{keepTogether(prompt)}</p>
          {tables && (
            <div className="mt-6 space-y-6">
              {tables.map((table, i) => <DataTable key={i} table={table} />)}
            </div>
          )}
        </section>

        <section className="lg:sticky lg:top-8 lg:row-span-2">
          <div className="mb-2 flex h-8 items-center gap-3 max-lg:h-11">
            <h2 id="answer" className="flex-1 text-base font-semibold">Your answer</h2>
            {timing && <TimeLeft minutes={minutes} />}
            <Button size="sm" onClick={() => setTiming((on) => !on)}>
              {timing ? 'Stop timer' : `Start a ${minutes}-minute timer`}
            </Button>
          </div>
          <AnswerBox
            ref={answerBox}
            value={answer}
            marks={marks}
            onChange={(e) => drafts.write(id, e.target.value)}
            aria-labelledby="answer"
            aria-describedby="answer-note"
            placeholder="How you would split the problem, what you assume, then the sums."
          />
          <CheckAnswer
            answer={answer}
            feedback={feedback}
            upToDate={upToDate}
            isNext={checkIsNext}
            noteId="answer-note"
            onCheck={() => feedback.check(answer, solutionOpen)}
            onRefuse={() => answerBox.current?.focus()}
            onRead={() => {
              feedbackHeading.current?.focus({ preventScroll: true })
              feedbackHeading.current?.scrollIntoView()
            }}
          />
        </section>

        <div className="space-y-10">
          {checked && (
            <CaseFeedback
              feedback={checked.feedback}
              isOld={!upToDate}
              canFind={(n) => marks.some((mark) => mark.n === n)}
              onFind={(n) => answerBox.current?.select(marks.find((mark) => mark.n === n)!)}
              heading={feedbackHeading}
            />
          )}
          <section>
            <h2 className="text-base font-semibold">Follow-up questions</h2>
            <p className="mt-1 text-xs text-muted">
              Write your own answer to the case first. Then take these one at a time, and answer each before you look at ours.
            </p>
            {opened > 0 && (
              <ol className="mt-4 divide-y divide-line border-y border-line">
                {followUps.slice(0, opened).map(({ question, answer }, i) => (
                  <li key={i} className="py-4">
                    <h3 ref={i === opened - 1 ? newest : undefined} tabIndex={-1} className="scroll-mb-40 text-sm font-medium">
                      {i + 1}. {question}
                    </h3>
                    {answersShown.includes(i) && (
                      <p className="anim-in mt-2 max-w-prose text-sm leading-relaxed">{keepTogether(answer)}</p>
                    )}
                    <Button
                      size="sm"
                      className="mt-3"
                      aria-expanded={answersShown.includes(i)}
                      aria-label={`${answerWord(i)} to question ${i + 1}`}
                      onClick={() => toggleAnswer(i)}
                    >
                      {answerWord(i)}
                    </Button>
                  </li>
                ))}
              </ol>
            )}
            {!solutionOpen && (
              <Button variant={checkIsNext ? 'secondary' : 'primary'} className="mt-4" onClick={() => setOpened((n) => n + 1)}>
                {opened < followUps.length ? `Open question ${opened + 1} of ${followUps.length}` : 'Show the worked solution'}
              </Button>
            )}
          </section>

          {solutionOpen && (
            <>
              <section>
                <h2 ref={newest} tabIndex={-1} className="scroll-mb-96 text-base font-semibold">Worked solution</h2>
                <ol className="mt-3 max-w-prose list-decimal space-y-3 pl-6 text-sm leading-relaxed marker:text-muted">
                  {solution.map((step, i) => <li key={i} className="pl-1">{keepTogether(step)}</li>)}
                </ol>
              </section>
              <section>
                <h2 className="text-base font-semibold">Common mistakes</h2>
                <ul className="mt-3 max-w-prose list-disc space-y-2 pl-6 text-sm leading-relaxed marker:text-muted">
                  {mistakes.map((mistake, i) => <li key={i} className="pl-1">{mistake}</li>)}
                </ul>
              </section>
            </>
          )}

          {(solutionOpen || isDone) && (
            <section className="space-y-4">
              <label className="flex w-fit cursor-pointer items-start gap-3 text-sm">
                <span className="flex h-5.5 items-center">
                  <Tick tone="correct" checked={isDone} onChange={() => toggleDone(id)} />
                </span>
                <span>
                  <span className="font-medium">I have worked through this case</span>
                  <span className="block text-xs text-muted">Ticking it counts toward your daily goal and streak.</span>
                </span>
              </label>
              {nextHref && (
                <Link to={nextHref} className={buttonClass(solutionOpen ? 'primary' : 'secondary')}>
                  Next case
                </Link>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  )
}

export default function PracticeCase() {
  const { caseId } = useParams()
  const item = CASES.find((c) => c.id === caseId)
  if (!item) return <NoProblem />
  return <CasePage key={caseId} item={item} />
}
