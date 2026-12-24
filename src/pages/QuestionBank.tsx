import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Field'
import { Difficulty } from '@/components/ui/Difficulty'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { BANK_SOURCES, QUESTION_BANK, type BankItem } from '@/data/questionBank'
import { ROLES } from '@/data/roles'
import { useFilterParams } from '@/hooks/useFilterParams'
import { cn } from '@/lib/cn'
import { useTicks } from '@/lib/useTicks'

/** With every row drawn, a tick takes three times as long. */
const PAGE = 100

const plain = (text: string) => text.toLowerCase().replaceAll('’', "'")
const searchText = new Map(QUESTION_BANK.map((q) => [q.id, plain(`${q.title} ${q.topics.join(' ')} ${q.source}`)]))

export default function QuestionBank() {
  const { profile } = useApp()
  const { ticked, toggle } = useTicks()
  const { params, set, show } = useFilterParams()

  const role = params.get('role') ?? (profile.targetRoles.length ? 'mine' : 'all')
  const topic = params.get('topic') ?? ''
  const difficulty = params.get('difficulty') ?? ''
  const source = params.get('source') ?? ''
  const todo = params.has('todo')
  const search = params.get('q') ?? ''

  const inRole = useMemo(() => {
    if (role === 'all') return QUESTION_BANK
    const roles: string[] = role === 'mine' ? profile.targetRoles : [role]
    const own = QUESTION_BANK.filter((q) => q.roles.some((r) => roles.includes(r)))
    // The first role is the one a question is mainly for. Those come before the ones borrowed from other roles.
    const isMain = (q: BankItem) => roles.includes(q.roles[0])
    return [...own.filter(isMain), ...own.filter((q) => !isMain(q))]
  }, [role, profile.targetRoles])
  const topics = useMemo(() => [...new Set(inRole.flatMap((q) => q.topics))].sort(), [inRole])

  const words = plain(search).split(/\s+/)
  const matching = inRole.filter(
    (q) =>
      (!topic || q.topics.includes(topic)) &&
      (!difficulty || q.difficulty === difficulty) &&
      (!source || q.source === source) &&
      words.every((w) => searchText.get(q.id)!.includes(w)),
  )
  const rows = todo ? matching.filter((q) => !ticked.has(q.id)) : matching
  const doneCount = matching.filter((q) => ticked.has(q.id)).length

  // Back to the first page when a filter changes.
  const filters = params.toString()
  const [opened, setOpened] = useState({ filters, count: PAGE })
  const shown = opened.filters === filters ? opened.count : PAGE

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
        <div className="w-36">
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
        <div className="w-38">
          <Select aria-label="Difficulty" value={difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
            <option value="">Any difficulty</option>
            {['Easy', 'Medium', 'Hard'].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </Select>
        </div>
        <div className="w-36">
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
          <table className="w-full table-fixed text-left text-xs">
            <thead>
              <tr className="text-xs text-muted">
                <th className="sticky top-0 z-10 w-12 rounded-tl-2xl bg-surface-2 py-2 pl-4 font-medium">
                  <span className="sr-only">Done</span>
                </th>
                <th className="sticky top-0 z-10 bg-surface-2 py-2 pr-4 font-medium">Question</th>
                <th className="sticky top-0 z-10 w-56 bg-surface-2 py-2 pr-4 font-medium">Topic</th>
                <th className="sticky top-0 z-10 w-24 bg-surface-2 py-2 pr-4 font-medium">Difficulty</th>
                <th className="sticky top-0 z-10 w-44 rounded-tr-2xl bg-surface-2 py-2 pr-4 font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map((q) => {
                const isDone = ticked.has(q.id)
                return (
                  <tr key={q.id} className="border-t border-line hover:bg-surface-2">
                    <td className="py-2 pl-4">
                      <input
                        type="checkbox"
                        checked={isDone}
                        onChange={() => toggle(q.id)}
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
                      {q.note && <span className="ml-2 text-muted">{q.note}</span>}
                    </td>
                    <td className="truncate py-2 pr-4 text-muted" title={q.topics.join(', ')}>{q.topics.join(', ')}</td>
                    <td className="py-2 pr-4"><Difficulty level={q.difficulty} /></td>
                    <td className="truncate py-2 pr-4 text-muted" title={q.source}>{q.source}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {rows.length > shown && (
            <div className="flex items-center gap-3 border-t border-line px-4 py-3">
              <Button size="sm" onClick={() => setOpened({ filters, count: shown + PAGE })}>
                Show {Math.min(PAGE, rows.length - shown)} more
              </Button>
              <p className="text-xs text-muted tabular-nums">
                {shown} of {rows.length} shown
              </p>
            </div>
          )}
        </Card>
      ) : (
        <EmptyState
          title={matching.length ? 'You’ve done all of these' : 'No question matches'}
          sub={matching.length ? 'Pick another topic or difficulty, or show the ones you’ve done.' : 'Try fewer words or clear a filter.'}
          action={<Button onClick={() => show(new URLSearchParams({ role: 'all' }))}>Show all {QUESTION_BANK.length}</Button>}
        />
      )}
    </>
  )
}
