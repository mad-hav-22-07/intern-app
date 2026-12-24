import { memo, useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { NoRole } from '@/components/study/NoRole'
import { Button } from '@/components/ui/Button'
import { Difficulty } from '@/components/ui/Difficulty'
import { SearchField, Select, Tick } from '@/components/ui/Field'
import { EmptyState, FilterBar, PageHeader } from '@/components/ui/Page'
import { TopicNav } from '@/components/ui/TopicNav'
import { useRole } from '@/context/useRole'
import { BANK_SOURCES, QUESTION_BANK, type BankDifficulty, type BankItem } from '@/data/questionBank'
import type { Role } from '@/data/roles'
import { useFilterParams } from '@/hooks/useFilterParams'
import { bankFor, type BankTopic } from '@/lib/bankTopics'
import { cn } from '@/lib/cn'
import { useTicks } from '@/lib/useTicks'

const DIFFICULTIES: BankDifficulty[] = ['Easy', 'Medium', 'Hard']

const plain = (text: string) => text.toLowerCase().replaceAll('’', "'")
const searchText = new Map(QUESTION_BANK.map((q) => [q.id, plain(`${q.title} ${q.topics.join(' ')} ${q.source}`)]))
const questions = (n: number) => `${n} ${n === 1 ? 'question' : 'questions'}`

/** Memoised, because one tick would otherwise draw every row again. The list hears the tick. */
const Row = memo(function Row({ q, isDone, showDifficulty }: { q: BankItem; isDone: boolean; showDifficulty: boolean }) {
  return (
    <li className="flex min-h-11 items-center gap-4 py-2.5">
      <Tick tone="correct" readOnly checked={isDone} data-id={q.id} aria-label={`Done: ${q.title}`} />
      <p className="min-w-0 flex-1 wrap-anywhere text-sm">
        <a
          href={q.url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn('font-medium hover:underline', isDone && 'text-muted')}
        >
          {q.title}
        </a>
        {q.note && <span className="ml-2 text-xs text-muted">{q.note}</span>}
      </p>
      {showDifficulty && (
        <span className="w-16 shrink-0">
          <Difficulty level={q.difficulty} />
        </span>
      )}
      <span className="w-36 shrink-0 truncate text-xs text-muted" title={q.source}>
        {q.source}
      </span>
    </li>
  )
})

function Rows({ title, items, ticked, showDifficulty }: { title: string; items: BankItem[]; ticked: Set<string>; showDifficulty: boolean }) {
  if (!items.length) return null
  return (
    <section>
      <h3 className="sticky top-0 z-10 flex items-baseline gap-2 border-b border-line bg-surface pb-2 pt-6 text-xs font-medium">
        {title}
        <span className="font-normal tabular-nums text-muted">{items.length}</span>
      </h3>
      <ul className="divide-y divide-line-soft">
        {items.map((q) => (
          <Row key={q.id} q={q} isDone={ticked.has(q.id)} showDifficulty={showDifficulty} />
        ))}
      </ul>
    </section>
  )
}

/** A topic by difficulty. What is borrowed from another role by topic instead, because it covers many. */
function TopicRows({ topic, ticked }: { topic: BankTopic; ticked: Set<string> }) {
  const groups = topic.borrowed ? [...new Set(topic.questions.map((q) => q.topics[0]))] : DIFFICULTIES
  return groups.map((title) => (
    <Rows
      key={title}
      title={title}
      items={topic.questions.filter((q) => (topic.borrowed ? q.topics[0] : q.difficulty) === title)}
      ticked={ticked}
      showDifficulty={topic.borrowed}
    />
  ))
}

function Heading({ title, right }: { title: string; right: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="shrink-0 text-xs tabular-nums text-muted">{right}</p>
    </div>
  )
}

function Bank({ role }: { role: Role }) {
  const { ticked, toggle } = useTicks()
  const { params, set } = useFilterParams()

  const difficulty = params.get('difficulty') ?? ''
  const source = params.get('source') ?? ''
  const todo = params.has('todo')

  const bank = useMemo(() => bankFor(role.id), [role.id])
  const all = useMemo(() => bank.flatMap((part) => part.topics), [bank])
  const topic = params.get('topic') ?? ''
  const asked = all.find((t) => t.id === topic)
  // An old link can name a topic that no longer has a list of its own. Searching for it finds the same questions.
  const search = params.get('q') ?? (asked ? '' : topic)
  const sources = useMemo(() => {
    const here = new Set(all.flatMap((t) => t.questions.map((q) => q.source)))
    return BANK_SOURCES.filter((s) => here.has(s))
  }, [all])

  const words = plain(search).split(/\s+/)
  const matches = (q: BankItem) =>
    (!difficulty || q.difficulty === difficulty) &&
    (!source || q.source === source) &&
    words.every((w) => searchText.get(q.id)!.includes(w))
  const doneIn = (list: BankItem[]) => list.filter((q) => ticked.has(q.id)).length

  const found = new Map(all.map((t) => [t.id, t.questions.filter(matches)]))
  const left = (t: BankTopic): BankTopic => ({ ...t, questions: found.get(t.id)!.filter((q) => !todo || !ticked.has(q.id)) })
  const everything = [...found.values()].flat()

  // A search looks through every topic. Otherwise one topic is open, the first one to begin with.
  const open = asked ?? (search.trim() ? undefined : all[0])
  const next = open && all[all.indexOf(open) + 1]
  const shown = (open ? [open] : all).map(left).filter((t) => t.questions.length)

  const addressOf = (topic: string) => {
    const to = new URLSearchParams(params)
    if (topic) to.set('topic', topic)
    else to.delete('topic')
    return `?${to}`
  }
  const topicOf = (t: BankTopic) => ({
    id: t.id,
    title: t.title,
    to: addressOf(t.id),
    done: doneIn(found.get(t.id)!),
    total: found.get(t.id)!.length,
  })
  const groups = bank.map((part) => ({ title: part.title, topics: part.topics.map(topicOf) }))
  if (search.trim()) {
    const total = everything.length
    groups.unshift({ title: undefined, topics: [{ id: '', title: 'All matches', to: addressOf(''), done: doneIn(everything), total }] })
  }

  return (
    <>
      <PageHeader
        title="Question bank"
        sub={`Questions for ${role.label} on other sites, by topic. Each one opens in a new tab. Tick it here once you’ve solved it.`}
      />
      <FilterBar count={`${questions(everything.length)}, ${doneIn(everything)} done`}>
        <SearchField
          label="Search questions"
          className="w-64"
          value={search}
          onChange={(q) => set({ q, topic: '' })}
        />
        <div className="w-40">
          <Select aria-label="Difficulty" value={difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
            <option value="">Any difficulty</option>
            {DIFFICULTIES.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </Select>
        </div>
        <div className="w-44">
          <Select aria-label="Source" value={source} onChange={(e) => set({ source: e.target.value })}>
            <option value="">All sources</option>
            {sources.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 px-1 text-sm">
          <Tick checked={todo} onChange={(e) => set({ todo: e.target.checked ? '1' : '' })} />
          Not done yet
        </label>
      </FilterBar>

      <div className="grid grid-cols-[13rem_minmax(0,1fr)] gap-x-10">
        <TopicNav groups={groups} current={open?.id ?? ''} />
        <div
          onChange={(e) => {
            const id = (e.target as HTMLInputElement).dataset.id
            if (id) toggle(id)
          }}
        >
          {shown.map((topic, i) => (
            <section key={topic.id} className={cn(i > 0 && 'mt-12')}>
              <Heading
                title={topic.borrowed ? `Borrowed from ${topic.title}` : topic.title}
                right={`${doneIn(found.get(topic.id)!)} of ${found.get(topic.id)!.length} done`}
              />
              <TopicRows topic={topic} ticked={ticked} />
            </section>
          ))}

          {!shown.length && (
            <EmptyState
              title={(open ? found.get(open.id)! : everything).length ? 'You’ve done all of these' : `No question matches${open ? ` in ${open.title}` : ''}`}
              sub={todo ? 'Untick “Not done yet” to see the ones you’ve done, or pick another topic.' : 'Try fewer words, another topic, or no filters.'}
              action={<Button onClick={() => set({ q: '', difficulty: '', source: '', todo: '', topic: asked?.id ?? '' })}>Clear filters</Button>}
            />
          )}

          {next && (
            <Link
              to={addressOf(next.id)}
              onClick={() => window.scrollTo(0, 0)}
              className="mt-10 inline-flex items-center gap-2 text-sm"
            >
              <span className="link">Next: {next.title}</span>
              <ArrowRight className="size-4 text-muted" />
            </Link>
          )}
        </div>
      </div>
    </>
  )
}

export default function QuestionBank() {
  const { role } = useRole()
  return role ? <Bank key={role.id} role={role} /> : <NoRole title="Question bank" />
}
