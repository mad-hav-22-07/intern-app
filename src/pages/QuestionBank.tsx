import { Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Field'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { BANK_SOURCES, QUESTION_BANK } from '@/data/questionBank'
import { ROLES } from '@/data/roles'
import { cn } from '@/lib/cn'

const LEVEL_COLOUR = { Easy: 'text-accent', Medium: 'text-warn', Hard: 'text-danger' }

export default function QuestionBank() {
  const { profile, done, toggleDone } = useApp()
  const [url, setUrl] = useSearchParams()
  // The router updates the URL at low priority, so inputs tied to it would drop letters. The URL follows these.
  const [params, setParams] = useState(url)
  useEffect(() => setParams(url), [url])

  const role = params.get('role') ?? (profile.targetRoles.length ? 'mine' : 'all')
  const topic = params.get('topic') ?? ''
  const difficulty = params.get('difficulty') ?? ''
  const source = params.get('source') ?? ''
  const todo = params.has('todo')
  const search = params.get('q') ?? ''

  const show = (next: URLSearchParams) => {
    setParams(next)
    setUrl(next, { replace: true })
  }
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    show(next)
  }

  const inRole = useMemo(() => {
    if (role === 'all') return QUESTION_BANK
    const roles: string[] = role === 'mine' ? profile.targetRoles : [role]
    return QUESTION_BANK.filter((q) => q.roles.some((r) => roles.includes(r)))
  }, [role, profile.targetRoles])
  const topics = useMemo(() => [...new Set(inRole.flatMap((q) => q.topics))].sort(), [inRole])

  const ticked = useMemo(() => new Set(done), [done])
  const words = search.toLowerCase().split(/\s+/)
  const matching = inRole.filter(
    (q) =>
      (!topic || q.topics.includes(topic)) &&
      (!difficulty || q.difficulty === difficulty) &&
      (!source || q.source === source) &&
      words.every((w) => `${q.title} ${q.topics.join(' ')} ${q.source}`.toLowerCase().includes(w)),
  )
  const rows = todo ? matching.filter((q) => !ticked.has(q.id)) : matching
  const doneCount = matching.filter((q) => ticked.has(q.id)).length

  return (
    <>
      <PageHeader
        title="Question bank"
        sub="Practice questions on other sites. Each one opens in a new tab. Tick it here once you’ve solved it."
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 max-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            aria-label="Search questions"
            placeholder="Search questions"
            className="pl-9"
            value={search}
            onChange={(e) => set({ q: e.target.value })}
          />
        </div>
        <div className="w-40">
          <Select aria-label="Role" value={role} onChange={(e) => set({ role: e.target.value, topic: '' })}>
            {profile.targetRoles.length > 0 && <option value="mine">My roles</option>}
            <option value="all">All roles</option>
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-44">
          <Select aria-label="Topic" value={topic} onChange={(e) => set({ topic: e.target.value })}>
            <option value="">All topics</option>
            {topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </div>
        <div className="w-32">
          <Select aria-label="Difficulty" value={difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
            <option value="">Any level</option>
            {Object.keys(LEVEL_COLOUR).map((d) => (
              <option key={d}>{d}</option>
            ))}
          </Select>
        </div>
        <div className="w-40">
          <Select aria-label="Source" value={source} onChange={(e) => set({ source: e.target.value })}>
            <option value="">All sources</option>
            {BANK_SOURCES.filter((s) => s === source || inRole.some((q) => q.source === s)).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </div>
        <label className="flex cursor-pointer items-center gap-2 px-1 text-sm">
          <input
            type="checkbox"
            checked={todo}
            onChange={(e) => set({ todo: e.target.checked ? '1' : '' })}
            className="size-4 accent-[var(--accent)]"
          />
          Not done yet
        </label>
      </div>

      <p className="mb-2 text-xs text-muted tabular-nums" aria-live="polite">
        {matching.length} {matching.length === 1 ? 'question' : 'questions'}, {doneCount} done
      </p>

      {rows.length ? (
        <Card>
          <table className="w-full table-fixed text-left text-[13px]">
            <thead>
              <tr className="text-xs text-muted">
                <th className="sticky top-16 z-10 w-12 rounded-tl-2xl bg-surface-2 py-2 pl-4 font-medium">
                  <span className="sr-only">Done</span>
                </th>
                <th className="sticky top-16 z-10 bg-surface-2 py-2 pr-4 font-medium">Question</th>
                <th className="sticky top-16 z-10 w-52 bg-surface-2 py-2 pr-4 font-medium">Topic</th>
                <th className="sticky top-16 z-10 w-24 bg-surface-2 py-2 pr-4 font-medium">Level</th>
                <th className="sticky top-16 z-10 w-60 rounded-tr-2xl bg-surface-2 py-2 pr-4 font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((q) => {
                const isDone = ticked.has(q.id)
                return (
                  <tr key={q.id} className="border-t border-line hover:bg-surface-2">
                    <td className="py-2 pl-4">
                      <input
                        type="checkbox"
                        checked={isDone}
                        onChange={() => toggleDone(q.id)}
                        aria-label={`Done: ${q.title}`}
                        className="block size-4 cursor-pointer accent-[var(--accent)]"
                      />
                    </td>
                    <td className="py-2 pr-4">
                      <a
                        href={q.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          'font-medium underline-offset-2 hover:text-accent hover:underline',
                          isDone && 'text-muted',
                        )}
                      >
                        {q.title}
                      </a>
                    </td>
                    <td className="truncate py-2 pr-4 text-muted">{q.topics.join(', ')}</td>
                    <td className={cn('py-2 pr-4', LEVEL_COLOUR[q.difficulty])}>{q.difficulty}</td>
                    <td className="truncate py-2 pr-4 text-muted">
                      {q.source}
                      {q.note && <span className="ml-2 text-xs">{q.note}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      ) : (
        <EmptyState
          title={matching.length ? 'You’ve done all of these' : 'No question matches'}
          sub={matching.length ? 'Pick another topic or level, or show the ones you’ve done.' : 'Try fewer words or clear a filter.'}
          action={<Button onClick={() => show(new URLSearchParams({ role: 'all' }))}>Show all {QUESTION_BANK.length}</Button>}
        />
      )}
    </>
  )
}
