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
import { useWide } from '@/hooks/useWide'
import { useUnsaved } from '@/lib/unsaved'

/** Questions stand in the margin and replies beside them, like an interview in print. The box lines up with the replies. */
const COLUMNS = 'grid gap-x-10 max-lg:grid-cols-1 max-lg:gap-y-2 lg:grid-cols-[13rem_minmax(0,44rem)]'
/** How close to the end of the page still counts as reading along, in pixels. */
const NEAR_END = 160

function Turn({ exchange: { question, reply, doing, problem, canRetry }, onRetry }: { exchange: Exchange; onRetry?: () => void }) {
  return (
    <li className={`${COLUMNS} border-t border-line py-7`}>
      <div className="self-start max-lg:mb-4 lg:sticky lg:top-7">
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
  const wide = useWide()
  const readingAlong = useRef(true)

  const company = companies?.find((c) => c.id === params.get('company'))
  const isEmpty = exchanges.length === 0
  const isOver = left === 0 && !replying

  useEffect(() => {
    const follow = () => {
      readingAlong.current = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - NEAR_END
    }
    window.addEventListener('scroll', follow, { passive: true })
    return () => window.removeEventListener('scroll', follow)
  }, [])
  // Someone who scrolled up to read stays where they are.
  useEffect(() => {
    if (exchanges.length && readingAlong.current) window.scrollTo(0, document.documentElement.scrollHeight)
  }, [exchanges])

  function send(text: string) {
    if (!text.trim() || replying) return
    readingAlong.current = true
    ask(text.trim(), { role: role?.id, companyId: company?.id })
    setQuestion('')
    box.current?.focus()
  }
  /** For buttons that go away once pressed, which would leave the keyboard nowhere. */
  function pressed(action: () => void) {
    action()
    box.current?.focus()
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
    <div className="-mb-10 flex min-h-[calc(100dvh-2.5rem)] flex-col">
      {header}
      {isEmpty && (
        <ul aria-label="Questions to start with">
          {(company ? examplesAbout(company.name) : examplesFor(role?.id)).map(({ about, question: example }) => (
            <li key={example} className={`${COLUMNS} border-t border-line-soft py-3.5 first:border-line`}>
              <p className="text-sm text-muted">{about}</p>
              <button
                type="button"
                onClick={() => send(example)}
                disabled={isOver}
                className="link w-fit text-left text-sm disabled:text-muted disabled:no-underline"
              >
                {example}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div role="log" aria-label="Conversation" aria-busy={replying}>
        <ol>
          {exchanges.map((exchange, i) => (
            <Turn
              key={i}
              exchange={exchange}
              onRetry={i === exchanges.length - 1 && left !== 0 ? () => send(exchange.question) : undefined}
            />
          ))}
        </ol>
      </div>

      <form onSubmit={submit} className={`${COLUMNS} sticky bottom-0 mt-auto border-t border-line bg-bg pb-5 pt-4 max-lg:pb-[max(1.25rem,var(--safe-bottom))] low:static`}>
        <div className="space-y-1 self-start text-xs text-muted">
          {company ? (
            <>
              <p className="line-clamp-2 wrap-anywhere">
                About {company.name}, {company.role} ({company.edition})
              </p>
              <button
                type="button"
                className="link"
                onClick={() => setParams((now) => (now.delete('company'), now), { replace: true })}
              >
                Ask about something else
              </button>
            </>
          ) : (
            role && <p>Preparing for {role.label}</p>
          )}
          {!isEmpty && (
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
                className="max-h-48 resize-none field-sizing-content"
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
