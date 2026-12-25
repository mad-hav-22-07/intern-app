import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { canBeSeen } from '@shared/contracts/common'
import { MAX_SPOKEN } from '@shared/contracts/interviews'
import { Button, buttonClass } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { BackLink, PageHeader } from '@/components/ui/Page'
import { useAboveKeyboard } from '@/hooks/useAboveKeyboard'
import { phoneToTop, useWide } from '@/hooks/useWide'
import { useInterview, useInterviews, type Failure, type Interview as Saved } from '@/hooks/useInterviews'
import { useNoInterruptions } from '@/lib/onClock'
import { clock } from '@/lib/time'

/** Quiet, because an interviewer doesn't hold a stopwatch up. It goes on through a reload. */
function useSecondsUntil(end: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return Math.max(0, Math.ceil((end - now) / 1000))
}

/** The end of what was said is in view, as it is what the next question follows from. */
function Earlier({ said }: { said: { asked: string; answer: string }[] }) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (end.current) end.current.scrollTop = end.current.scrollHeight
  }, [said.length])

  return (
    <section aria-labelledby="earlier" className="border-line max-lg:border-t max-lg:pt-6 lg:border-l lg:pl-8">
      <h2 id="earlier" className="text-xs font-medium text-muted">Earlier</h2>
      <div ref={end} tabIndex={0} role="group" aria-labelledby="earlier" className="scroll-thin mt-3 lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto lg:pr-3">
        <ol className="space-y-6 text-xs">
          {said.map(({ asked, answer }, i) => (
            <li key={i}>
              <p className="text-muted wrap-anywhere"><span className="sr-only">The interviewer: </span>{asked}</p>
              <p className="mt-1.5 whitespace-pre-wrap wrap-anywhere"><span className="sr-only">You: </span>{answer}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/** Under the box, so that the box stays where it is. */
const Note = ({ children }: { children: ReactNode }) => (
  <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-2 px-4 py-3 text-sm max-sm:flex-col max-sm:items-start">{children}</div>
)

function Problem({ failure: { message, offer }, roundId, onSend, onEnd, onAgain }: {
  failure: Failure
  roundId: string
  /** Null for a hint, which has its own button. */
  onSend: (() => void) | null
  onEnd: () => void
  onAgain: () => void
}) {
  return (
    <div role="alert">
      <Note>
        <p className="wrap-anywhere">
          {message}
          {offer === 'new interview' && ' Starting again deletes this one, so copy what you want to keep first.'}
        </p>
        {offer === 'review' && <Button size="sm" onClick={onEnd}>Get my review</Button>}
        {offer === 'new interview' && <Button size="sm" onClick={onAgain}>Start again</Button>}
        {offer === 'fixed questions' && (
          <Link to={`?round=${roundId}&fixed=1`} className={buttonClass('secondary', 'sm')}>Use the fixed questions</Link>
        )}
        {(offer === 'send again' || offer === 'send again later') && onSend && <Button size="sm" onClick={onSend}>Send again</Button>}
      </Note>
    </div>
  )
}

/** An interview that is going on: the question, the box under it, and what was said before at the side. */
export function Interview({ interview, now, round }: { interview: Saved; now: NonNullable<Saved['now']>; round: { label: string; minutes: number } }) {
  const { id, roundId, said, questions, startedAt } = interview
  const { draft, type, waiting, heard, failure, failed, answer, hint, end } = useInterview(id)
  const { forget } = useInterviews()
  const navigate = useNavigate()
  const seconds = useSecondsUntil(startedAt + round.minutes * 60_000)
  const [ending, setEnding] = useState(false)
  const wide = useWide()
  const form = useRef<HTMLFormElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const notes = useRef<HTMLDivElement>(null)
  const answerBox = useAboveKeyboard()
  useNoInterruptions(true)

  /** Once the reply begins, the answer has been said and the next question takes its place. */
  const speaking = heard !== ''
  const reading = waiting === 'turn'
  const before = speaking ? [...said, { asked: now.asked, answer: draft.trim() }] : said
  const canSend = canBeSeen(draft) && !waiting

  // On a phone the notes start below the screen.
  useEffect(() => {
    if (!wide && (now.hint || failure)) notes.current!.scrollIntoView({ block: 'nearest' })
  }, [now.hint, failure])

  /** The button that was pressed is disabled now, which would leave the keyboard nowhere. A phone's keyboard would cover what comes next. */
  function afterPress() {
    if (wide) box.current!.focus()
    else box.current!.blur()
  }
  function send() {
    if (!canSend) return
    answer()
    afterPress()
    if (!wide) form.current!.scrollIntoView()
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    send()
  }

  return (
    <>
      <BackLink to="/mock-interview">Mock interviews</BackLink>
      <PageHeader
        title={round.label}
        sub={`Question ${now.question} of ${questions}${now.followUp ? ', follow-up' : ''}`}
        actions={
          <p role="timer" className="pt-1.5 text-sm tabular-nums text-muted">
            {seconds > 0 ? `${clock(seconds)} left` : 'Time is up'}
          </p>
        }
      />

      <div className="grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form ref={form} onSubmit={submit} className="max-lg:scroll-mt-4">
          <h2 id="asked" className="min-h-17 max-w-[46ch] text-2xl max-lg:text-xl font-medium text-pretty wrap-anywhere">
            {speaking ? heard : now.asked}
          </h2>
          <p role="status" className="sr-only">
            {reading ? 'The interviewer is reading your answer.' : said.length > 0 && now.asked}
          </p>
          {/* On its side a phone with its keyboard open has no room for buttons below the field. */}
          <div ref={answerBox} className="max-lg:mb-(--keyboard) max-lg:scroll-mb-[calc(0.5rem+var(--keyboard))] low:sm:grid low:sm:grid-cols-[minmax(0,1fr)_auto] low:sm:gap-x-4">
            <Textarea
              ref={box}
              value={speaking ? '' : draft}
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e)
              }}
              readOnly={reading}
              maxLength={MAX_SPOKEN}
              rows={8}
              autoFocus={wide}
              aria-labelledby="asked"
              placeholder={speaking ? '' : 'Answer the way you would say it out loud.'}
              className="mt-6 max-lg:mt-4 low:h-36 read-only:bg-surface-2 read-only:text-muted"
            />
            <div className="mt-3 flex items-center gap-3 max-sm:flex-wrap low:sm:mt-4 low:sm:w-36 low:sm:flex-col low:sm:items-stretch low:sm:gap-1">
              <Button type="submit" variant="primary" className="w-32 low:sm:w-full" disabled={!canSend}>
                Send answer
              </Button>
              <p className="flex items-center gap-2 text-xs text-muted max-sm:flex-1 low:sm:empty:hidden">
                {reading ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    {speaking ? 'The interviewer is talking' : 'The interviewer is reading your answer'}
                  </>
                ) : draft.length > MAX_SPOKEN - 500 ? (
                  `${(MAX_SPOKEN - draft.length).toLocaleString('en-IN')} characters left`
                ) : (
                  wide && 'or Ctrl/Cmd + Enter'
                )}
              </p>
              <div className="ml-auto flex gap-1 max-sm:-mx-4 max-sm:basis-[calc(100%+2rem)] max-sm:justify-between low:sm:ml-0 low:sm:flex-col">
                {!now.hint && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={!!waiting}
                    onClick={() => {
                      hint()
                      afterPress()
                    }}
                  >
                    {waiting === 'hint' ? 'Thinking of a hint…' : 'Give me a hint'}
                  </Button>
                )}
                <Button type="button" variant="ghost" disabled={reading} onClick={() => setEnding(true)}>
                  End interview
                </Button>
              </div>
            </div>
          </div>

          <div ref={notes} className="mt-5 space-y-3 max-lg:scroll-mb-4">
            <div role="status">
              {now.hint && !speaking && (
                <Note>
                  <p className="anim-in max-w-[65ch] wrap-anywhere">
                    <span className="font-semibold">Hint: </span>
                    {now.hint}
                  </p>
                </Note>
              )}
            </div>
            {failure && (
              <Problem
                failure={failure}
                roundId={roundId}
                onSend={failed === 'turn' ? send : null}
                onEnd={end}
                onAgain={() => {
                  forget(id)
                  navigate(`?round=${roundId}`, { replace: true })
                }}
              />
            )}
            <div role="status">
              {seconds === 0 && !reading && (
                <Note>
                  <p>
                    Time is up, and a real interviewer would stop here. Finish this answer if you want it in the review, then
                    end the interview.
                  </p>
                </Note>
              )}
            </div>
          </div>
        </form>

        {before.length > 0 && <Earlier said={before} />}
      </div>

      <Modal
        open={ending}
        onClose={() => setEnding(false)}
        title="End the interview?"
        sub={
          said.length > 0
            ? `You can’t go on with it afterwards. You get a review of ${said.length === 1 ? 'the answer' : `the ${said.length} answers`} you’ve sent.${canBeSeen(draft) ? ' What is in the box now isn’t sent, so the review leaves it out.' : ''}`
            : 'You haven’t sent an answer yet, so there is nothing to review.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setEnding(false)}>Go on</Button>
            <Button
              variant="danger"
              onClick={() => {
                end()
                phoneToTop()
                if (!said.length) navigate('/mock-interview')
              }}
            >
              {said.length > 0 ? 'End and get my review' : 'End interview'}
            </Button>
          </>
        }
      />
    </>
  )
}
