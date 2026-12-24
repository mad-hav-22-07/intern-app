import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MAX_QUESTION } from '@shared/contracts/assistant'
import { ReplyText } from '@/components/assistant/ReplyText'
import { Button, buttonClass } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { useCompanies } from '@/data/bluebook'
import { ROLE_MAP, ROLES } from '@/data/roles'
import { useAssistant, type Exchange } from '@/hooks/useAssistant'

const EXAMPLES = [
  'Which quant firms take mechanical students?',
  'What does Optiver ask in its interviews?',
  'I have three weeks before online tests. Where do I start?',
  'Which competitions close this week?',
]
/** How close to the end of the page still counts as reading along, in pixels. */
const NEAR_END = 160

function Turn({ exchange: { question, reply, doing, problem }, onRetry }: { exchange: Exchange; onRetry?: () => void }) {
  return (
    <li className="space-y-3">
      <div className="ml-auto w-fit max-w-[85%] rounded-xl bg-surface-2 px-4 py-2.5">
        <h2 className="sr-only">You asked</h2>
        <p className="whitespace-pre-wrap text-sm leading-relaxed wrap-anywhere">{question}</p>
      </div>
      <h2 className="sr-only">The assistant replied</h2>
      {reply && <ReplyText text={reply} />}
      {doing && !reply && <p className="text-sm text-muted">{doing}…</p>}
      {problem && (
        <div className="flex items-center gap-4">
          <p className="text-sm text-danger">{problem}</p>
          {onRetry && <Button size="sm" onClick={onRetry}>Send again</Button>}
        </div>
      )}
    </li>
  )
}

export default function Assistant() {
  const { targetRoles } = useApp().profile
  const [params, setParams] = useSearchParams()
  const { companies } = useCompanies()
  const { on, error, retry, exchanges, replying, questionsLeft: left, ask, stop, clear } = useAssistant()
  const [question, setQuestion] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)
  const readingAlong = useRef(true)

  const role = ROLES.find((r) => r.id === params.get('role'))?.id ?? targetRoles[0]
  const company = companies?.find((c) => c.id === params.get('company'))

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
    ask(text.trim(), { role, companyId: company?.id })
    setQuestion('')
    box.current?.focus()
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    send(question)
  }

  const header = (
    <PageHeader
      title="Assistant"
      sub="Answers about companies, competitions and what to study next, from this site's own data."
      actions={exchanges.length > 0 && <Button onClick={clear}>New chat</Button>}
    />
  )
  if (error) {
    return (
      <>
        {header}
        <EmptyState title="The assistant didn't load" sub={error} action={<Button onClick={retry}>Try again</Button>} />
      </>
    )
  }
  if (on === null) {
    return (
      <>
        {header}
        <div className="space-y-3" aria-busy aria-label="Loading the assistant">
          <Skeleton className="h-5 w-2/5" />
          <Skeleton className="h-24 w-full" />
        </div>
      </>
    )
  }
  if (!on) {
    return (
      <>
        {header}
        <EmptyState
          title="The assistant isn't switched on yet"
          sub="Until it is, the Blue Book has every company's rounds, cutoffs and stipends, and what students said."
          action={<Link to="/blue-book" className={buttonClass('primary')}>Open the Blue Book</Link>}
        />
      </>
    )
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-3xl flex-col">
      {header}
      {exchanges.length === 0 && (
        <section aria-label="Questions to start with" className="space-y-2">
          <p className="text-sm text-muted">{company ? `Ask anything about ${company.name}, or start with one of these.` : 'Start with one of these, or type your own.'}</p>
          <ul className="space-y-1">
            {(company ? ['What are the rounds, and what do they ask?', 'What cutoff and stipend did they give?', 'How should I prepare for them?'] : EXAMPLES).map((example) => (
              <li key={example}>
                <button type="button" onClick={() => send(example)} disabled={left === 0} className="text-left text-sm text-accent hover:underline disabled:text-muted disabled:no-underline">
                  {example}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div role="log" aria-label="Conversation" aria-busy={replying}>
        <ol className="space-y-8 pb-8">
          {exchanges.map((exchange, i) => (
            <Turn
              key={i}
              exchange={exchange}
              onRetry={i === exchanges.length - 1 && left !== 0 ? () => send(exchange.question) : undefined}
            />
          ))}
        </ol>
      </div>

      <form onSubmit={submit} className="sticky bottom-0 mt-auto space-y-2 border-t border-line bg-bg py-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted">
          <label htmlFor="question" className="min-w-0 truncate">
            {company ? `About ${company.name}, ${company.role} (${company.edition})` : role ? `Preparing for ${ROLE_MAP[role].label}` : 'Your question'}
          </label>
          {company && (
            <button
              type="button"
              className="shrink-0 hover:text-ink"
              onClick={() => setParams((now) => (now.delete('company'), now), { replace: true })}
            >
              Ask about something else
            </button>
          )}
        </div>
        <div className="flex items-end gap-2">
          <Textarea
            id="question"
            ref={box}
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              send(question)
            }}
            maxLength={MAX_QUESTION}
            disabled={left === 0}
            placeholder={left === 0 ? "You've asked all of today's questions" : exchanges.length ? 'Ask a follow-up' : 'Type a question'}
            className="resize-none"
          />
          {replying ? (
            <Button type="button" className="w-16" onClick={stop}>Stop</Button>
          ) : (
            <Button type="submit" variant="primary" className="w-16" disabled={!question.trim() || left === 0}>Send</Button>
          )}
        </div>
        <p className="text-xs text-muted">
          {left === 0
            ? 'You get more after midnight.'
            : `${left === 1 ? '1 question' : `${left} questions`} left today. It can be wrong, so check what matters in the Blue Book.`}
        </p>
      </form>
    </div>
  )
}
