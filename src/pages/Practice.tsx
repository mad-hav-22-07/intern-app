import { Link, useNavigate } from 'react-router-dom'
import { Check } from 'lucide-react'
import { NoRole } from '@/components/study/NoRole'
import { TopicSection } from '@/components/study/TopicSection'
import { Button } from '@/components/ui/Button'
import { Difficulty } from '@/components/ui/Difficulty'
import { SearchField, Select, Tick } from '@/components/ui/Field'
import { EmptyState, FilterBar, PageHeader } from '@/components/ui/Page'
import { RowGroup } from '@/components/ui/RowGroup'
import { TopicNav } from '@/components/ui/TopicNav'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import type { BankDifficulty } from '@/data/questionBank'
import { useFilterParams } from '@/hooks/useFilterParams'
import { cn } from '@/lib/cn'
import { practiceFor, TYPE_LABEL, type PracticeItem, type PracticeTopic, type PracticeType } from '@/lib/practiceTopics'

const DIFFICULTIES: BankDifficulty[] = ['Easy', 'Medium', 'Hard']

/** Such as "Coding problems and SQL". */
function namesOf(topics: PracticeTopic[]) {
  const types = [...new Set(topics.flatMap((t) => t.items.map((p) => p.type)))]
  const cases = topics.some((t) => t.id === 'Business') ? 'cases' : 'guesstimates'
  const names: Record<PracticeType, string> = { code: 'coding problems', sql: 'SQL', cases }
  const text = new Intl.ListFormat('en-GB').format(types.map((t) => names[t]))
  return text[0].toUpperCase() + text.slice(1)
}

function Row({ item, isDone }: { item: PracticeItem; isDone: boolean }) {
  const { title, type, topics, minutes, difficulty, href } = item
  return (
    <li className="group relative flex min-h-11 items-center gap-4 py-2.5 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-y-1">
      {/* The link covers the whole row. */}
      <Link
        to={href}
        className={cn(
          'min-w-0 flex-1 wrap-anywhere text-sm font-medium after:absolute after:inset-0 group-hover:underline',
          'focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mark',
          isDone && 'text-muted',
        )}
      >
        {title}
      </Link>
      <span
        className={cn(
          'shrink-0 truncate text-xs tabular-nums text-muted max-sm:row-start-2 max-sm:w-auto max-sm:whitespace-normal',
          type === 'cases' ? 'w-20' : 'w-52',
        )}
      >
        {minutes ? `${minutes} min` : topics.join(', ')}
      </span>
      <span className="w-16 shrink-0 max-sm:w-auto max-sm:text-right">
        <Difficulty level={difficulty} />
      </span>
      <span className="flex w-18 shrink-0 items-center justify-end gap-1.5 text-xs text-correct max-sm:col-start-2 max-sm:row-start-1 max-sm:w-auto">
        {isDone && (
          <>
            <Check className="size-4" /> {type === 'cases' ? 'Done' : 'Solved'}
          </>
        )}
      </span>
    </li>
  )
}

export default function Practice() {
  const { done } = useApp()
  const { role } = useRole()
  const navigate = useNavigate()
  // In the address, so going back from a problem returns to the same list.
  const { params, set } = useFilterParams()
  if (!role) return <NoRole title="Practice" />

  const { own, rest } = practiceFor(role.id)
  const all = [...own, ...rest]
  const type = params.get('type') ?? ''
  const difficulty = params.get('difficulty') ?? ''
  // Addresses from before say `status=unsolved`.
  const todo = params.has('todo') || params.get('status') === 'unsolved'
  const topic = params.get('topic') ?? ''
  const asked = all.find((t) => t.id === topic)
  // An old link can name a topic that has no list of its own here. Searching for it finds the same problems.
  const search = params.get('q') ?? (asked ? '' : topic)

  const words = search.toLowerCase().split(/\s+/)
  const matches = (p: PracticeItem) =>
    (!type || p.type === type) &&
    (!difficulty || p.difficulty === difficulty) &&
    words.every((w) => `${p.title} ${p.topics.join(' ')} ${p.heading}`.toLowerCase().includes(w))
  const filtered = !!(search.trim() || type || difficulty)

  const found = new Map(all.map((t) => [t, t.items.filter(matches)]))
  const foundIn = (topics: PracticeTopic[]) => topics.flatMap((t) => found.get(t)!)
  const doneIn = (items: PracticeItem[]) => items.filter((p) => done.includes(p.id)).length
  // What belongs to other roles stays out of the way until it is picked or looked for.
  const wide = filtered ? all : own
  const left = (t: PracticeTopic) => found.get(t)!.filter((p) => !(todo && done.includes(p.id)))
  const shown = (asked ? [asked] : wide).filter((t) => left(t).length)
  const items = foundIn(asked ? [asked] : wide)

  const addressOf = (id: string) => {
    const to = new URLSearchParams(params)
    if (id) to.set('topic', id)
    else to.delete('topic')
    return `?${to}`
  }
  const link = (id: string, title: string, list: PracticeItem[]) => ({
    id,
    title,
    to: addressOf(id),
    done: doneIn(list),
    total: list.length,
  })
  const linkTo = (t: PracticeTopic) => link(t.id, t.title, found.get(t)!)

  const pickOne = () => {
    const open = items.filter((p) => !done.includes(p.id))
    const from = open.length ? open : items
    navigate(from[Math.floor(Math.random() * from.length)].href)
  }

  return (
    <>
      <PageHeader
        title="Practice"
        sub={`${namesOf(own)} for ${role.label}, by topic. You work on them here, in the browser.`}
        actions={
          <Button disabled={!items.length} onClick={pickOne}>
            Pick one for me
          </Button>
        }
      />
      <FilterBar count={`${doneIn(items)} of ${items.length} done`}>
        <SearchField label="Search practice" className="w-64" value={search} onChange={(q) => set({ q, topic: '' })} />
        <div className="w-36">
          <Select aria-label="Type" value={type} onChange={(e) => set({ type: e.target.value, topic: '' })}>
            <option value="">Any type</option>
            {Object.entries(TYPE_LABEL).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-40">
          <Select aria-label="Difficulty" value={difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
            <option value="">Any difficulty</option>
            {DIFFICULTIES.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </Select>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 px-1 text-sm">
          <Tick checked={todo} onChange={(e) => set({ todo: e.target.checked ? '1' : '', status: '' })} />
          Not done yet
        </label>
      </FilterBar>

      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-10">
        <TopicNav
          groups={[
            { topics: [link('', filtered ? 'All matches' : 'All topics', foundIn(wide))] },
            { topics: own.map(linkTo) },
            { title: 'For other roles', topics: rest.map(linkTo) },
          ]}
          current={asked?.id ?? ''}
        />
        <div>
          {shown.map((t) => {
            const list = found.get(t)!
            const rows = (some: PracticeItem[]) => some.map((p) => <Row key={p.id} item={p} isDone={done.includes(p.id)} />)
            return (
              <TopicSection key={t.id} title={t.title} right={`${doneIn(list)} of ${list.length} done`}>
                {own.includes(t) ? (
                  <ul className="mt-3 divide-y divide-line-soft border-t border-line">{rows(left(t))}</ul>
                ) : (
                  [...new Set(left(t).map((p) => p.heading))].map((heading) => {
                    const under = left(t).filter((p) => p.heading === heading)
                    return (
                      <RowGroup key={heading} title={heading} count={under.length}>
                        {rows(under)}
                      </RowGroup>
                    )
                  })
                )}
              </TopicSection>
            )
          })}

          {!shown.length && (
            <EmptyState
              title={items.length ? 'You’ve done all of these' : `Nothing matches${asked ? ` in ${asked.title}` : ''}`}
              sub={todo ? 'Untick “Not done yet” to see the ones you’ve done, or pick another topic.' : 'Try fewer words, another topic, or no filters.'}
              action={
                <Button onClick={() => set({ q: '', type: '', difficulty: '', todo: '', status: '', topic: asked?.id ?? '' })}>
                  Clear filters
                </Button>
              }
            />
          )}
        </div>
      </div>
    </>
  )
}
