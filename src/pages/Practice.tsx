import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, Search } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Field'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { CODING_PROBLEMS } from '@/data/coding'
import type { BankDifficulty } from '@/data/questionBank'
import { SQL_PROBLEMS } from '@/data/sql'
import { cn } from '@/lib/cn'
import { LANGS } from '@/lib/harness'

type Listed = {
  id: string
  title: string
  difficulty: BankDifficulty
  topics: string[]
  href: string
}

const listed = (base: string) => (p: Omit<Listed, 'href'>): Listed => ({ ...p, href: `${base}/${p.id}` })
const CODING = CODING_PROBLEMS.map(listed('/practice'))
const SQL = SQL_PROBLEMS.map(listed('/practice/sql'))

const LANGUAGES = new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(LANGS.map((l) => l.label))

const DIFFICULTIES: BankDifficulty[] = ['Easy', 'Medium', 'Hard']
const DIFFICULTY_COLOR: Record<BankDifficulty, string> = {
  Easy: 'text-accent',
  Medium: 'text-warn',
  Hard: 'text-danger',
}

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
  // In the URL, so going back from a problem returns to the same list. The router updates the URL at low
  // priority, so inputs tied to it would drop letters. The URL follows these.
  const [url, setUrl] = useSearchParams()
  const [params, setParams] = useState(url)
  useEffect(() => setParams(url), [url])
  const type = params.get('type') === 'sql' ? 'sql' : 'code'
  const difficulty = params.get('difficulty') ?? ''
  const topic = params.get('topic') ?? ''
  const status = params.get('status') ?? ''
  const query = params.get('q') ?? ''

  const show = (next: URLSearchParams) => {
    setParams(next)
    setUrl(next, { replace: true })
  }
  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    show(next)
  }
  const showAll = (of: 'code' | 'sql') => show(new URLSearchParams(of === 'sql' ? { type: 'sql' } : {}))

  const solved = useMemo(() => new Set(done), [done])
  const pool = type === 'sql' ? SQL : CODING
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
        sub={
          type === 'sql'
            ? 'Write the query and check it against real rows in SQLite.'
            : `Solve in the browser in ${LANGUAGES}.`
        }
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
          ]}
        />
        <div className="flex gap-5">
          <Solved label="Solved" {...count(pool)} />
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
            onChange={(e) => setFilter('q', e.target.value)}
            placeholder="Search problems"
            aria-label="Search problems"
            className="pl-9"
          />
        </div>
        <Filter label="Difficulty" value={difficulty} onChange={(v) => setFilter('difficulty', v)} all="Any difficulty">
          {DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}
        </Filter>
        <Filter label="Topic" value={topic} onChange={(v) => setFilter('topic', v)} all="Any topic">
          {topics.map((t) => <option key={t}>{t}</option>)}
        </Filter>
        <Filter label="Status" value={status} onChange={(v) => setFilter('status', v)} all="Any status">
          <option value="unsolved">Not solved</option>
          <option value="solved">Solved</option>
        </Filter>
      </div>

      {list.length ? (
        <Card className="overflow-hidden">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="bg-surface-2 text-2xs text-muted">
              <tr>
                <th scope="col" className="w-12 py-2 pl-4 font-medium">
                  <span className="sr-only">Solved</span>
                </th>
                <th scope="col" className="py-2 font-medium">Problem</th>
                <th scope="col" className="w-2/5 py-2 font-medium">Topics</th>
                <th scope="col" className="w-28 py-2 font-medium">Difficulty</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} className="relative border-t border-line transition-colors duration-150 hover:bg-surface-2">
                  <td className="pl-4">
                    {solved.has(p.id) && <Check className="size-4 text-accent" aria-label="Solved" />}
                  </td>
                  <td className="h-11 truncate pr-4 font-medium">
                    {/* The link covers the whole row. */}
                    <Link to={p.href} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent">
                      {p.title}
                    </Link>
                  </td>
                  <td className="truncate pr-4 text-xs text-muted">{p.topics.join(', ')}</td>
                  <td className={cn('text-xs font-medium', DIFFICULTY_COLOR[p.difficulty])}>{p.difficulty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <EmptyState
          title="No problems match these filters"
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
