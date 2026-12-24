import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { AskAnswer, AskInput } from '@shared/contracts/bluebook'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { ROLE_MAP } from '@/data/roles'
import { api } from '@/lib/api'

const EXAMPLES = [
  'Which quant firms take mechanical students?',
  'What does Optiver ask in the interview?',
  'Median cutoff for consulting',
]

type Asked = { rollNo: string; question: string; answer: AskAnswer }

/** Kept while the site is open, so coming back from a source doesn't lose the answer. */
let lastAsked: Asked | null = null

const INTRO: Record<AskAnswer['mode'], string> = {
  ai: 'Written by AI from the entries below. Open them before you rely on it.',
  computed: "Worked out from the book's entries, not by AI, including:",
  search: 'Closest entries',
}

function Answer({
  question,
  answer,
  onClear,
}: {
  question: string
  answer: AskAnswer
  onClear: () => void
}) {
  const { search } = useLocation()
  const { mode, sources, questionsLeftToday: left } = answer
  const nothingFound = mode === 'search' && !sources.length

  return (
    <div className="border-t border-line px-5 py-4">
      <div className="flex items-start justify-between gap-4">
        <h2 className="min-w-0 break-words text-sm font-semibold">{question}</h2>
        <button onClick={onClear} className="shrink-0 text-xs text-muted hover:text-ink">
          Clear
        </button>
      </div>
      {answer.answer && (
        <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-relaxed">{answer.answer}</p>
      )}
      {nothingFound && (
        <p className="mt-2 text-sm text-muted">
          No entry matches that. Try a company name, a profile, or a topic such as SQL.
        </p>
      )}
      {sources.length > 0 && (
        <>
          <p className="mt-3 text-xs text-muted">{INTRO[mode]}</p>
          <ul className="mt-1.5 divide-y divide-line-soft">
            {sources.map((s) => (
              <li key={s.companyId} className="py-2 text-[13px] leading-relaxed">
                <Link
                  to={`/blue-book/${s.companyId}`}
                  state={{ list: search }}
                  className="font-medium text-accent hover:underline"
                >
                  {s.name}, {s.role}
                </Link>
                <span className="ml-2 text-xs text-muted">{s.edition}</span>
                <p className="text-muted">{s.excerpt}</p>
              </li>
            ))}
          </ul>
        </>
      )}
      {mode === 'ai' && (
        <p className="mt-2 text-xs text-muted">
          {left === 1 ? '1 AI answer' : `${left} AI answers`} left today
        </p>
      )}
      {mode === 'search' && left === 0 && (
        <p className="mt-2 text-xs text-muted">
          You've used today's AI answers, so only entries are shown. You get more tomorrow.
        </p>
      )}
    </div>
  )
}

export function AskBox({ profile, edition }: Pick<AskInput, 'profile' | 'edition'>) {
  const { rollNo } = useApp().profile
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState(lastAsked?.rollNo === rollNo ? lastAsked : null)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scope = [profile && ROLE_MAP[profile].label, edition].filter(Boolean).join(', ')

  async function ask(text: string) {
    setQuestion(text)
    setAsking(true)
    setError(null)
    try {
      const answer = await api.post<AskAnswer>('/bluebook/ask', { question: text, profile, edition })
      lastAsked = { rollNo, question: text, answer }
      setAsked(lastAsked)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setAsking(false)
    }
  }

  function clear() {
    lastAsked = null
    setAsked(null)
    setQuestion('')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!asking) void ask(question)
  }

  return (
    <Card>
      <form onSubmit={submit} className="px-5 py-4">
        <label htmlFor="ask" className="text-sm font-semibold">
          Ask the Blue Book
        </label>
        <div className="mt-2 flex gap-2">
          <Input
            id="ask"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            required
            minLength={5}
            maxLength={400}
            placeholder="CGPA cutoff for Goldman Sachs"
          />
          <Button type="submit" variant="primary" disabled={asking}>
            Ask
          </Button>
        </div>
        {scope && <p className="mt-2 text-xs text-muted">Looks at {scope} first, from your filters.</p>}
        {!asked && !asking && !error && (
          <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            Try:
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => void ask(example)}
                className="text-accent hover:underline"
              >
                {example}
              </button>
            ))}
          </p>
        )}
      </form>

      <div aria-live="polite" aria-busy={asking}>
        {asking ? (
          <div className="space-y-2.5 border-t border-line px-5 py-4">
            <p className="text-xs text-muted">Reading the entries. This can take up to 30 seconds.</p>
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : error ? (
          <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-4">
            <p className="text-sm text-danger">{error}</p>
            <Button size="sm" onClick={() => void ask(question)}>
              Try again
            </Button>
          </div>
        ) : (
          asked && <Answer question={asked.question} answer={asked.answer} onClear={clear} />
        )}
      </div>
    </Card>
  )
}
