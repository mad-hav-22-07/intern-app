import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { CheckMark } from '@/components/ui/Field'
import { EmptyState, PageHeader, SectionTitle } from '@/components/ui/Page'
import { Progress } from '@/components/ui/Progress'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import {
  KIND_WORD,
  LINK_WORD,
  STUDY_TRACKS,
  TRACK_MAP,
  trackDifficulties,
  trackItemIds,
  type ItemDifficulty,
  type StudyTrack,
  type TrackGroup,
  type TrackItem,
} from '@/data/quant'
import { cn } from '@/lib/cn'

const DIFFICULTY_COLOR: Record<ItemDifficulty, string> = {
  Easy: 'text-accent',
  Medium: 'text-warn',
  Hard: 'text-danger',
  Deadly: 'text-danger',
}

function ItemRow({
  item,
  showDifficulty,
  isDone,
  onToggle,
}: {
  item: TrackItem
  showDifficulty: boolean
  isDone: boolean
  onToggle: () => void
}) {
  const { label, title = label, url, topic, difficulty } = item
  return (
    <li className="flex h-10 items-center gap-3 px-4 text-sm transition-colors duration-150 hover:bg-surface-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        onClick={onToggle}
        className="flex h-full min-w-0 flex-1 items-center gap-3 text-left -outline-offset-2"
      >
        <CheckMark checked={isDone} />
        {title !== label && <span className="w-8 shrink-0 text-xs tabular-nums text-muted">{label}</span>}
        <span className={cn('truncate', isDone && 'text-muted')}>{title}</span>
      </button>
      {topic && <span className="shrink-0 text-xs text-muted">{topic}</span>}
      {showDifficulty && difficulty && (
        <span className={cn('w-14 shrink-0 text-xs font-medium', DIFFICULTY_COLOR[difficulty])}>{difficulty}</span>
      )}
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="grid size-7 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:text-ink"
          aria-label={`Open ${title} in a new tab`}
        >
          <ArrowUpRight className="size-4" />
        </a>
      )}
    </li>
  )
}

function Group({
  group,
  shown,
  doneSet,
}: {
  group: TrackGroup
  /** The items left after filtering. "Mark all" only touches these. */
  shown: TrackItem[]
  doneSet: Set<string>
}) {
  const { toggleDone, setManyDone } = useApp()
  const total = group.items.length
  const doneCount = group.items.filter((i) => doneSet.has(i.id)).length
  const allShownDone = shown.every((i) => doneSet.has(i.id))
  const mixed = new Set(group.items.map((i) => i.difficulty)).size > 1

  return (
    <section>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{group.title}</h2>
          {group.note && <p className="mt-0.5 text-xs text-muted">{group.note}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-3 text-xs">
          <span className="tabular-nums text-muted">
            {doneCount} of {total}
          </span>
          <button
            type="button"
            onClick={() => setManyDone(shown.map((i) => i.id), !allShownDone)}
            className="font-medium text-accent hover:underline"
          >
            {allShownDone ? 'Clear all' : 'Mark all done'}
          </button>
        </div>
      </div>

      {group.layout === 'grid' ? (
        <div className="flex flex-wrap gap-1.5">
          {shown.map((item) => {
            const isDone = doneSet.has(item.id)
            return (
              <button
                key={item.id}
                type="button"
                role="checkbox"
                aria-checked={isDone}
                aria-label={item.title ?? `${group.title}, ${item.label}`}
                onClick={() => toggleDone(item.id)}
                className={cn(
                  'grid size-9 place-items-center rounded-lg border text-xs tabular-nums transition-colors duration-150',
                  isDone ? 'border-accent bg-accent text-accent-fg' : 'border-line hover:bg-surface-2',
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line-soft">
            {shown.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                showDifficulty={mixed}
                isDone={doneSet.has(item.id)}
                onToggle={() => toggleDone(item.id)}
              />
            ))}
          </ul>
        </Card>
      )}
    </section>
  )
}

function TrackList({ tracks, doneSet }: { tracks: StudyTrack[]; doneSet: Set<string> }) {
  return (
    <ul className="space-y-0.5">
      {tracks.map((track) => {
        const ids = trackItemIds(track)
        return (
          <li key={track.id}>
            <Link
              to={`/study/${track.id}`}
              className="-mx-3 flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 transition-colors duration-150 hover:bg-surface-2"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm">{track.title}</span>
                {track.by && <span className="block truncate text-xs text-muted">{track.by}</span>}
              </span>
              {ids.length > 0 && (
                <span className="shrink-0 text-xs tabular-nums text-muted">
                  {ids.filter((id) => doneSet.has(id)).length}/{ids.length}
                </span>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export default function StudyTrackPage() {
  const { trackId } = useParams()
  const { done } = useApp()
  const [difficulty, setDifficulty] = useState<ItemDifficulty | 'All'>('All')
  const [hideDone, setHideDone] = useState(false)
  const doneSet = useMemo(() => new Set(done), [done])

  const track = trackId ? TRACK_MAP[trackId] : undefined
  if (!track) {
    return (
      <div className="max-w-xl">
        <PageHeader title="There is no tracker at this address" sub="It may have been renamed. These are the ones we have." />
        <TrackList tracks={STUDY_TRACKS} doneSet={doneSet} />
      </div>
    )
  }

  const ids = trackItemIds(track)
  const doneCount = ids.filter((id) => doneSet.has(id)).length
  const difficulties = trackDifficulties(track)
  const groups = track.groups
    .map((group) => ({
      group,
      shown: group.items.filter(
        (i) => (difficulty === 'All' || i.difficulty === difficulty) && !(hideDone && doneSet.has(i.id)),
      ),
    }))
    .filter(({ shown }) => shown.length > 0)

  return (
    <>
      <Link to="/" className="mb-3 inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> Dashboard
      </Link>
      <PageHeader title={track.title} sub={track.blurb} />

      <div className="grid grid-cols-[minmax(0,1fr)_16rem] items-start gap-8">
        <div className="min-w-0 space-y-8">
          {ids.length > 0 && (
            <div className="flex items-center gap-4">
              <Progress className="flex-1" value={(doneCount / ids.length) * 100} />
              <p className="text-xs tabular-nums text-muted">
                <span className="font-medium text-ink">{doneCount}</span> of {ids.length} done
              </p>
            </div>
          )}

          {ids.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {difficulties.length > 1 ? (
                <Tabs
                  label="Difficulty"
                  value={difficulty}
                  onChange={setDifficulty}
                  items={(['All', ...difficulties] as const).map((d) => ({
                    value: d,
                    label: d,
                    count: d === 'All' ? undefined : track.groups.flatMap((g) => g.items).filter((i) => i.difficulty === d).length,
                  }))}
                />
              ) : (
                <span />
              )}
              <button
                type="button"
                role="checkbox"
                aria-checked={hideDone}
                onClick={() => setHideDone((v) => !v)}
                className="flex items-center gap-2 whitespace-nowrap text-xs"
              >
                <CheckMark checked={hideDone} /> Hide finished
              </button>
            </div>
          )}

          {groups.map(({ group, shown }) => (
            <Group key={group.id} group={group} shown={shown} doneSet={doneSet} />
          ))}
          {!groups.length &&
            (ids.length ? (
              <EmptyState
                title="Everything here is finished"
                action={<Button onClick={() => { setHideDone(false); setDifficulty('All') }}>Show all items</Button>}
              />
            ) : (
              <EmptyState title="Nothing to tick here" sub="This one is open-ended. Use the links on the right." />
            ))}
        </div>

        <aside className="space-y-8">
          <section>
            <SectionTitle>Get it</SectionTitle>
            <p className="-mt-1 mb-3 text-xs text-muted">
              {[KIND_WORD[track.kind], track.by, track.effort].filter(Boolean).join(' · ')}
            </p>
            <ul className="space-y-3">
              {track.links.map((l) => (
                <li key={l.url} className="text-sm">
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                  >
                    {l.label}
                    <ArrowUpRight className="size-3.5 shrink-0" aria-label="Opens in a new tab" />
                  </a>
                  <p className="text-xs text-muted">{[LINK_WORD[l.kind], l.note].filter(Boolean).join('. ')}</p>
                </li>
              ))}
            </ul>
            {track.provenance && <p className="mt-4 text-xs text-muted">{track.provenance}</p>}
          </section>

          <section>
            <SectionTitle>Other trackers</SectionTitle>
            <TrackList tracks={STUDY_TRACKS.filter((t) => t.id !== track.id)} doneSet={doneSet} />
          </section>
        </aside>
      </div>
    </>
  )
}
