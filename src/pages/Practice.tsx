import { useMemo, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Search } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Difficulty } from '@/components/ui/Difficulty'
import { Input, Select } from '@/components/ui/Field'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { CASES } from '@/data/cases'
import { CODING_PROBLEMS } from '@/data/coding'
import type { BankDifficulty } from '@/data/questionBank'
import { SQL_PROBLEMS } from '@/data/sql'
import { useFilterParams } from '@/hooks/useFilterParams'
import { LANGS } from '@/lib/harness'

type Listed = {
  id: string
  title: string
  difficulty: BankDifficulty
  topics: string[]
  minutes?: number
  href: string
}

const listed = (base: string) => (p: Omit<Listed, 'href'>): Listed => ({ ...p, href: `${base}/${p.id}` })
const CODING = CODING_PROBLEMS.map(listed('/practice'))
const SQL = SQL_PROBLEMS.map(listed('/practice/sql'))
const CASE_LIST = CASES.map((c) => listed('/practice/case')({ ...c, topics: [c.kind] }))

const LANGUAGES = new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(LANGS.map((l) => l.label))

type Type = 'code' | 'sql' | 'cases'

const problems = { items: 'problems', item: 'Problem', topic: 'Topic', done: 'Solved', notDone: 'Not solved' }
const LISTS: Record<Type, { pool: Listed[]; sub: string; words: typeof problems }> = {
  code: { pool: CODING, sub: `Solve in the browser in ${LANGUAGES}.`, words: problems },
  sql: { pool: SQL, sub: 'Write the query and check it against real rows in SQLite.', words: problems },
  cases: {
    pool: CASE_LIST,
    sub: 'Write your answer, take the follow-up questions one at a time, then compare with the worked solution.',
    words: { items: 'cases', item: 'Case', topic: 'Kind', done: 'Done', notDone: 'Not done' },
  },
}

const DIFFICULTIES: BankDifficulty[] = ['Easy', 'Medium', 'Hard']

function Solved({ label, done, total }: { label: string; done: number; total: number }) {
  return (
    <p className="text-xs text-muted">
      {label}{' '}
      <span className="font-medium tabular-nums text-ink">
        {done}/{total}
      </span>
    </p>
  )
}

export default function Practice() {
  const { done } = useApp()
  const navigate = useNavigate()
  // In the URL, so going back from a problem returns to the same list.
  const { params, set, show } = useFilterParams()
  const asked = params.get('type')
  const type: Type = asked === 'sql' || asked === 'cases' ? asked : 'code'
  const { pool, sub, words } = LISTS[type]
  const difficulty = params.get('difficulty') ?? ''
  const topic = params.get('topic') ?? ''
  const status = params.get('status') ?? ''
  const query = params.get('q') ?? ''

  const showAll = (of: Type) => show(new URLSearchParams(of === 'code' ? {} : { type: of }))

  const solved = useMemo(() => new Set(done), [done])
  const topics = useMemo(() => [...new Set(pool.flatMap((p) => p.topics))].sort(), [pool])

  const list = pool.filter(
    (p) =>
      (!difficulty || p.difficulty === difficulty) &&
      (!topic || p.topics.includes(topic)) &&
      (!status || solved.has(p.id) === (status === 'solved')) &&
      `${p.title} ${p.topics.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const count = (problems: Listed[]) => ({
    done: problems.filter((p) => solved.has(p.id)).length,
    total: problems.length,
  })

  return (
    <>
      <PageHeader
        title="Practice"
        sub={sub}
        actions={
          <Button
            disabled={!list.length}
            onClick={() => navigate(list[Math.floor(Math.random() * list.length)].href)}
          >
            Pick one for me
          </Button>
        }
      />

      <div className="mb-4 flex items-center justify-between">
        <Tabs
          label="Problem type"
          value={type}
          onChange={showAll}
          items={[
            { value: 'code', label: 'Coding', count: CODING.length },
            { value: 'sql', label: 'SQL', count: SQL.length },
            { value: 'cases', label: 'Cases', count: CASE_LIST.length },
          ]}
        />
        <div className="flex gap-5">
          <Solved label={words.done} {...count(pool)} />
          {DIFFICULTIES.map((d) => (
            <Solved key={d} label={d} {...count(pool.filter((p) => p.difficulty === d))} />
          ))}
        </div>
      </div>

      <div className="mb-3 grid grid-cols-[1fr_10rem_12rem_10rem] gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(e) => set({ q: e.target.value })}
            placeholder={`Search ${words.items}`}
            aria-label={`Search ${words.items}`}
            className="pl-9"
          />
        </div>
        <Filter label="Difficulty" value={difficulty} onChange={(difficulty) => set({ difficulty })} all="Any difficulty">
          {DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}
        </Filter>
        <Filter label={words.topic} value={topic} onChange={(topic) => set({ topic })} all={`Any ${words.topic.toLowerCase()}`}>
          {topics.map((t) => <option key={t}>{t}</option>)}
        </Filter>
        <Filter label="Status" value={status} onChange={(status) => set({ status })} all="Any status">
          <option value="unsolved">{words.notDone}</option>
          <option value="solved">{words.done}</option>
        </Filter>
      </div>

      {list.length ? (
        <Card className="overflow-hidden">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="bg-surface-2 text-2xs text-muted">
              <tr>
                <th scope="col" className="w-12 py-2 pl-4 font-medium">
                  <span className="sr-only">{words.done}</span>
                </th>
                <th scope="col" className="py-2 font-medium">{words.item}</th>
                <th scope="col" className="w-2/5 py-2 font-medium">{type === 'cases' ? 'Kind' : 'Topics'}</th>
                {type === 'cases' && <th scope="col" className="w-28 py-2 font-medium">Time</th>}
                <th scope="col" className="w-28 py-2 font-medium">Difficulty</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} className="relative border-t border-line transition-colors duration-150 hover:bg-surface-2">
                  <td className="pl-4">
                    {solved.has(p.id) && <Check className="size-4 text-accent" aria-label={words.done} />}
                  </td>
                  <td className="h-11 truncate pr-4 font-medium">
                    {/* The link covers the whole row. */}
                    <Link to={p.href} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent">
                      {p.title}
                    </Link>
                  </td>
                  <td className="truncate pr-4 text-xs text-muted">{p.topics.join(', ')}</td>
                  {p.minutes && <td className="text-xs tabular-nums text-muted">{p.minutes} min</td>}
                  <td><Difficulty level={p.difficulty} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <EmptyState
          title={`No ${words.items} match these filters`}
          action={<Button onClick={() => showAll(type)}>Clear filters</Button>}
        />
      )}
    </>
  )
}

function Filter({
  label,
  value,
  onChange,
  all,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  all: string
  children: ReactNode
}) {
  return (
    <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all}</option>
      {children}
    </Select>
  )
}
