import { useEffect, useRef, useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { MAX_QUESTION } from '@shared/contracts/assistant'
import { examplesAbout, examplesFor } from '@/components/assistant/examples'
import { ReplyText } from '@/components/assistant/ReplyText'
import { LoadError } from '@/components/friends/Status'
import { Button, buttonClass } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/Page'
import { useRole } from '@/context/useRole'
import { useCompanies } from '@/data/bluebook'
import { STOPPED, useAssistant, type Exchange } from '@/hooks/useAssistant'
import { isWide, useWide } from '@/hooks/useWide'
import { useUnsaved } from '@/lib/unsaved'

/** Questions stand in the margin and replies beside them, like an interview in print. The box lines up with the replies. */
const COLUMNS = 'grid gap-x-10 max-lg:grid-cols-1 max-lg:gap-y-2 lg:grid-cols-[13rem_minmax(0,44rem)]'
/** How close to the end of the page still counts as reading along, in pixels. */
const NEAR_END = 160
/** Between the bar of a phone and the question whose reply is arriving. */
const GAP = 16

function Turn({ exchange: { question, reply, doing, problem, canRetry }, onRetry }: { exchange: Exchange; onRetry?: () => void }) {
  return (
    <li className={`${COLUMNS} border-t border-line py-7 max-lg:py-5`}>
      <div className="self-start max-lg:mb-2 lg:sticky lg:top-7">
        <h2 className="sr-only">You asked</h2>
        <p className="whitespace-pre-wrap text-sm font-semibold wrap-anywhere">{question}</p>
      </div>
      <div className="max-w-[65ch] space-y-4">
        <h2 className="sr-only">The assistant replied</h2>
        {reply && <ReplyText text={reply} />}
        {doing && (
          <p className="flex items-center gap-2.5 text-sm text-muted">
            <LoaderCircle className="size-4 shrink-0 animate-spin" /> {doing}…
          </p>
        )}
        {problem && (
          <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-2 px-4 py-3">
            <p className={problem === STOPPED ? 'text-sm text-muted' : 'text-sm text-danger'}>{problem}</p>
            {onRetry && canRetry && <Button size="sm" onClick={onRetry}>Send again</Button>}
          </div>
        )}
      </div>
    </li>
  )
}

export default function Assistant() {
  const { role } = useRole()
  const [params, setParams] = useSearchParams()
  const { companies } = useCompanies()
  const { on, error, retry, exchanges, replying, questionsLeft: left, ask, stop, clear } = useAssistant()
  const [question, setQuestion] = useState('')
  useUnsaved(question.trim() !== '')
  const box = useRef<HTMLTextAreaElement>(null)
  const turns = useRef<HTMLOListElement>(null)
  const wide = useWide()
  const readingAlong = useRef(true)
  const lastY = useRef(0)

  const company = companies?.find((c) => c.id === params.get('company'))
  const isEmpty = exchanges.length === 0
  const isOver = left === 0 && !replying

  function follow() {
    const below = document.documentElement.scrollHeight - window.innerHeight - window.scrollY
    if (isWide()) readingAlong.current = below < NEAR_END
    // A finger moves the page less than a wheel does, so any move up means they are reading.
    else if (below < GAP) readingAlong.current = true
    else if (window.scrollY < lastY.current) readingAlong.current = false
    lastY.current = window.scrollY
  }
  useEffect(() => {
    // On its side, a phone's browser would hold the box in place while the reply grows above it.
    const { classList } = document.documentElement
    classList.add('max-lg:[overflow-anchor:none]')
    window.addEventListener('scroll', follow, { passive: true })
    return () => {
      classList.remove('max-lg:[overflow-anchor:none]')
      window.removeEventListener('scroll', follow)
    }
  }, [])
  // Someone who scrolled up to read stays where they are.
  useEffect(() => {
    // The page can hear of a finger's move only after more of the reply has come.
    if (!isWide()) follow()
    if (!exchanges.length || !readingAlong.current) return
    let to = document.documentElement.scrollHeight
    if (!isWide()) {
      // A reply is longer than a phone, so it stops with the question at the top, and they read down from there.
      const [question, reply] = [...turns.current!.lastElementChild!.children].map((el) => el.getBoundingClientRect().top)
      const bar = document.querySelector('[data-bar]')!.clientHeight
      to = Math.max(window.scrollY, Math.min(to, window.scrollY + Math.max(question, reply - window.innerHeight / 3) - bar - GAP))
    }
    window.scrollTo(0, to)
  }, [exchanges])

  function send(text: string) {
    if (!text.trim() || replying) return
    readingAlong.current = true
    ask(text.trim(), { role: role?.id, companyId: company?.id })
    setQuestion('')
    // On a phone the keyboard would stay open over the reply.
    if (wide) box.current?.focus()
    else box.current?.blur()
  }
  /** For buttons that go away once pressed, which would leave the keyboard nowhere. */
  function pressed(action: () => void) {
    action()
    if (wide) box.current?.focus()
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    send(question)
  }

  const header = (
    <PageHeader
      title="Assistant"
      sub="Ask in your own words. It answers from our Blue Book, competitions, study material and question bank."
    />
  )
  if (error) {
    return (
      <>
        {header}
        <LoadError message={error} onRetry={retry} />
      </>
    )
  }
  if (on === null) {
    return (
      <>
        {header}
        <div aria-busy aria-label="Loading the assistant">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${COLUMNS} border-t border-line py-4`}>
              <Skeleton className="h-5.5 w-28" />
              <Skeleton className="h-5.5 w-80" />
            </div>
          ))}
        </div>
      </>
    )
  }
  if (!on) {
    return (
      <>
        {header}
        <EmptyState
          title="The assistant isn’t switched on yet"
          sub="Until it is, the Blue Book has every company’s rounds, cutoffs and stipends, and what students said."
          action={<Link to="/blue-book" className={buttonClass('primary')}>Open the Blue Book</Link>}
        />
      </>
    )
  }

  return (
    // As tall as the window less the page's top gap, so the box stands at the bottom from the first question on.
    <div className="flex flex-col max-lg:-mb-[calc(2.5rem+var(--safe-bottom))] max-lg:min-h-[calc(100dvh-var(--bar)-1.5rem)] lg:-mb-10 lg:min-h-[calc(100dvh-2.5rem)]">
      {header}
      {isEmpty && (
        <ul aria-label="Questions to start with">
          {(company ? examplesAbout(company.name) : examplesFor(role?.id)).map(({ about, question: example }) => (
            <li key={example} className={`${COLUMNS} border-t border-line-soft py-3.5 first:border-line max-lg:gap-y-0! max-lg:pt-3 max-lg:pb-1.5`}>
              <p className="text-sm text-muted">{about}</p>
              <button
                type="button"
                onClick={() => send(example)}
                disabled={isOver}
                className="link w-fit text-left text-sm disabled:text-muted disabled:no-underline max-lg:py-2.5"
              >
                {example}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div role="log" aria-label="Conversation" aria-busy={replying}>
        <ol ref={turns}>
          {exchanges.map((exchange, i) => (
            <Turn
              key={i}
              exchange={exchange}
              onRetry={i === exchanges.length - 1 && left !== 0 ? () => send(exchange.question) : undefined}
            />
          ))}
        </ol>
      </div>

      {!wide && !isEmpty && (
        <p className="mb-4 flex flex-wrap items-center gap-x-4 text-xs text-muted">
          <button type="button" className="link" onClick={() => pressed(clear)}>
            New chat
          </button>
          Reloading the page clears it too.
        </p>
      )}
      <form onSubmit={submit} className={`${COLUMNS} sticky bottom-0 mt-auto border-t border-line bg-bg pb-5 pt-4 max-lg:bottom-(--keyboard) max-lg:pt-3 max-lg:pb-[max(0.75rem,var(--safe-bottom))] low:landscape:static`}>
        <div className="self-start text-xs text-muted max-lg:flex max-lg:items-center max-lg:justify-between max-lg:gap-4 max-lg:empty:hidden lg:space-y-1">
          {company ? (
            <>
              <p className="line-clamp-2 wrap-anywhere max-lg:line-clamp-3">
                About {company.name}, {company.role} ({company.edition})
              </p>
              <button
                type="button"
                className="link shrink-0"
                onClick={() => setParams((now) => (now.delete('company'), now), { replace: true })}
              >
                Ask about something else
              </button>
            </>
          ) : (
            // On a phone the bar says so.
            role && wide && <p>Preparing for {role.label}</p>
          )}
          {wide && !isEmpty && (
            <>
              <button type="button" className="link block" onClick={() => pressed(clear)}>
                New chat
              </button>
              <p>Reloading the page clears it too.</p>
            </>
          )}
        </div>
        {isOver ? (
          <div className="rounded-xl bg-surface-2 px-4 py-3">
            <p className="text-sm font-medium">You’ve asked all of today’s questions</p>
            <p className="mt-0.5 text-sm text-muted">
              You get more after midnight. Until then, every entry is in the <Link to="/blue-book" className="link text-ink">Blue Book</Link>.
            </p>
          </div>
        ) : (
          <div>
            <div className="flex items-end gap-2">
              <Textarea
                aria-label="Your question"
                ref={box}
                rows={2}
                enterKeyHint="send"
                autoFocus={wide}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
                  e.preventDefault()
                  send(question)
                }}
                maxLength={MAX_QUESTION}
                placeholder={isEmpty ? 'Type a question' : 'Ask a follow-up'}
                className="max-h-48 resize-none field-sizing-content max-lg:max-h-32 max-lg:min-h-11"
              />
              {replying ? (
                <Button type="button" className="w-20" onClick={() => pressed(stop)}>Stop</Button>
              ) : (
                <Button type="submit" variant="primary" className="w-20" disabled={!question.trim()}>Send</Button>
              )}
            </div>
            <p className="mt-2 text-xs text-muted">
              {isEmpty && 'What you type is sent to Claude, an AI model made by Anthropic, without your name. '}
              {left === 1 ? '1 question' : `${left} questions`} left today. It can be wrong, so check what matters in the Blue Book.
            </p>
          </div>
        )}
      </form>
    </div>
  )
}
