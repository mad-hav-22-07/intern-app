import { Link, useParams } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { TopicSection } from '@/components/study/TopicSection'
import { Button, buttonClass } from '@/components/ui/Button'
import { Difficulty } from '@/components/ui/Difficulty'
import { Select, Tick } from '@/components/ui/Field'
import { BackLink, EmptyState, FilterBar, PageHeader } from '@/components/ui/Page'
import { TopicNav } from '@/components/ui/TopicNav'
import { useApp } from '@/context/AppContext'
import {
  KIND_WORD,
  TRACK_MAP,
  trackDifficulties,
  type StudyTrack,
  type TrackGroup,
  type TrackItem,
} from '@/data/quant'
import { useFilterParams } from '@/hooks/useFilterParams'
import { cn } from '@/lib/cn'
import { useTicks } from '@/lib/useTicks'
import { nextItem } from '@/lib/useTrackProgress'

const isMixed = (group: TrackGroup) => new Set(group.items.map((i) => i.difficulty)).size > 1

function ItemRow({
  item,
  showTopic,
  showDifficulty,
  isDone,
  onToggle,
}: {
  item: TrackItem
  showTopic: boolean
  showDifficulty: boolean
  isDone: boolean
  onToggle: () => void
}) {
  const { label, title = label, url, topic, difficulty } = item
  return (
    <li className="flex min-h-11 items-center gap-4 py-2.5">
      <Tick tone="correct" checked={isDone} onChange={onToggle} aria-label={`Done: ${title}`} />
      {title !== label && <span className="-mr-2 w-7 shrink-0 text-xs tabular-nums text-muted">{label}</span>}
      <span className={cn('min-w-0 flex-1 wrap-anywhere text-sm font-medium', isDone && 'text-muted')}>
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" className="hover:underline">
            {title}
          </a>
        ) : (
          title
        )}
      </span>
      {showTopic && <span className="w-36 shrink-0 truncate text-xs text-muted">{topic}</span>}
      {showDifficulty && difficulty && (
        <span className="w-16 shrink-0">
          <Difficulty level={difficulty} />
        </span>
      )}
    </li>
  )
}

function Group({
  group,
  counted,
  shown,
  ticks,
}: {
  group: TrackGroup
  /** The items at the chosen difficulty, finished or not. */
  counted: TrackItem[]
  /** The items left after filtering. "Mark all" only touches these. */
  shown: TrackItem[]
  ticks: ReturnType<typeof useTicks>
}) {
  const { ticked, toggle, setMany } = ticks
  const { title, note, items, layout } = group
  const allShownDone = shown.every((i) => ticked.has(i.id))

  return (
    <TopicSection
      title={title}
      note={note}
      right={
        <>
          {counted.filter((i) => ticked.has(i.id)).length} of {counted.length} done
          <button type="button" onClick={() => setMany(shown.map((i) => i.id), !allShownDone)} className="link text-ink">
            {allShownDone ? 'Clear all' : 'Mark all done'}
          </button>
        </>
      }
    >
      {layout === 'grid' ? (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-5">
          {shown.map((item) => {
            const isDone = ticked.has(item.id)
            return (
              <button
                key={item.id}
                type="button"
                role="checkbox"
                aria-checked={isDone}
                aria-label={item.title ?? `${title}, ${item.label}`}
                onClick={() => toggle(item.id)}
                className={cn(
                  'grid size-10 place-items-center rounded-lg border text-xs tabular-nums transition-colors duration-150',
                  isDone ? 'border-correct bg-correct text-correct-fg' : 'border-line hover:border-control hover:bg-surface-2',
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line-soft border-t border-line">
          {shown.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              showTopic={items.some((i) => i.topic && i.topic !== title)}
              showDifficulty={isMixed(group)}
              isDone={ticked.has(item.id)}
              onToggle={() => toggle(item.id)}
            />
          ))}
        </ul>
      )}
    </TopicSection>
  )
}

/** What it is, and where to read, buy or open it. */
function Sources({ track }: { track: StudyTrack }) {
  return (
    <div className="mb-8 grid grid-cols-[13rem_minmax(0,1fr)] gap-x-10">
      <p className="text-xs text-muted">
        {[KIND_WORD[track.kind], track.effort].filter(Boolean).join(', ')}
        <br />
        {track.by}
      </p>
      <ul className="flex flex-wrap gap-x-10 gap-y-4 text-sm">
        {track.links.map(({ url, label, kind, note }) => (
          <li key={url} className="max-w-80">
            <a href={url} target="_blank" rel="noreferrer" className="link">
              {label}
            </a>
            <ArrowUpRight className="ml-1 inline size-3.5 text-muted" aria-label="Opens in a new tab" />
            {kind === 'free' && <span className="ml-1 text-xs text-muted">free</span>}
            {note && <p className="mt-1 text-xs text-muted">{note}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Tracker({ track }: { track: StudyTrack }) {
  const { done } = useApp()
  const ticks = useTicks()
  const { ticked } = ticks
  const { params, set } = useFilterParams()
  const difficulty = params.get('difficulty') ?? ''
  const todo = params.has('todo')
  const asked = track.groups.find((g) => g.id === params.get('topic'))

  const hasNav = track.groups.length > 1
  const items = track.groups.flatMap((g) => g.items)
  const doneIn = (list: TrackItem[]) => list.filter((i) => ticked.has(i.id)).length
  // Not where each level is a group already.
  const difficulties = track.groups.some(isMixed) ? trackDifficulties(track) : []
  const ids = new Set(items.map((i) => i.id))
  const next = nextItem(items, ticked, done.filter((id) => ids.has(id)).at(-1))

  const ofLevel = (g: TrackGroup) => g.items.filter((i) => !difficulty || i.difficulty === difficulty)
  const groups = (asked ? [asked] : track.groups)
    .map((group) => ({ group, counted: ofLevel(group), shown: ofLevel(group).filter((i) => !(todo && ticked.has(i.id))) }))
    .filter(({ shown }) => shown.length)

  const link = (id: string, title: string, list: TrackItem[]) => {
    const to = new URLSearchParams(params)
    if (id) to.set('topic', id)
    else to.delete('topic')
    return { id, title, to: `?${to}`, done: doneIn(list), total: list.length }
  }

  return (
    <>
      <BackLink to="/material">Study material</BackLink>
      <PageHeader
        title={track.title}
        sub={track.blurb}
        actions={
          next?.url && (
            <a href={next.url} target="_blank" rel="noreferrer" className={buttonClass('primary', 'md', 'max-w-80')}>
              <span className="truncate">Next: {next.title}</span>
              <ArrowUpRight className="size-4 shrink-0" aria-label="Opens in a new tab" />
            </a>
          )
        }
      />
      <Sources track={track} />

      <FilterBar count={hasNav ? `${doneIn(items)} of ${items.length} done` : undefined}>
        {difficulties.length > 0 && (
          <div className="w-40">
            <Select aria-label="Difficulty" value={difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
              <option value="">Any difficulty</option>
              {difficulties.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </Select>
          </div>
        )}
        <label className={cn('flex h-10 cursor-pointer items-center gap-2.5 text-sm', difficulties.length > 0 && 'px-1')}>
          <Tick checked={todo} onChange={(e) => set({ todo: e.target.checked ? '1' : '' })} />
          Not done yet
        </label>
      </FilterBar>

      <div className={cn(hasNav && 'grid grid-cols-[13rem_minmax(0,1fr)] gap-x-10')}>
        {hasNav && (
          <TopicNav
            groups={[
              { topics: [link('', 'All of it', track.groups.flatMap(ofLevel))] },
              { topics: track.groups.map((g) => link(g.id, g.title, ofLevel(g))) },
            ]}
            current={asked?.id ?? ''}
          />
        )}
        <div>
          {groups.map(({ group, counted, shown }) => (
            <Group key={group.id} group={group} counted={counted} shown={shown} ticks={ticks} />
          ))}
          {!groups.length && (
            <EmptyState
              title={todo ? 'You’ve done all of these' : 'Nothing here at that difficulty'}
              sub="Clear the filters to see everything again."
              action={<Button onClick={() => set({ difficulty: '', todo: '' })}>Clear filters</Button>}
            />
          )}
        </div>
      </div>
    </>
  )
}

export default function StudyTrackPage() {
  const { trackId } = useParams()
  const track = trackId ? TRACK_MAP[trackId] : undefined
  if (track) return <Tracker track={track} />
  return (
    <>
      <BackLink to="/material">Study material</BackLink>
      <PageHeader title="There is no tracker at this address" />
      <EmptyState
        title="It may have been renamed"
        sub="Study material lists every tracker for the role you are preparing for."
        action={
          <Link to="/material" className={buttonClass('primary')}>
            Open study material
          </Link>
        }
      />
    </>
  )
}
