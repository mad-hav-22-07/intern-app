import { useState } from 'react'
import type { LeaderboardRow } from '@shared/contracts/friends'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { Select } from '@/components/ui/Field'
import { FilterBar } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
import { cn } from '@/lib/cn'
import { PersonName } from './PersonName'
import { LoadError, RowSkeletons } from './Status'
import { useApi } from './useApi'

export function Leaderboard() {
  const [range, setRange] = useState<'week' | 'all'>('week')
  const { data: rows, stale, error, reload } = useApi<LeaderboardRow[]>(`/friends/leaderboard?range=${range}`)
  const me = rows?.find((r) => r.isMe)
  const number = 'w-36 text-right tabular-nums'
  const ranked = (on: boolean) => cn(number, on ? 'font-semibold' : 'text-muted')

  return (
    <>
      <FilterBar count={me && !stale ? `You’re ranked ${me.rank} of ${rows?.length}` : undefined}>
        <div className="w-64 max-sm:basis-full!">
          <Select aria-label="Rank by" value={range} onChange={(e) => setRange(e.target.value as typeof range)}>
            <option value="week">Most done in the last 7 days</option>
            <option value="all">Most problems solved</option>
          </Select>
        </div>
      </FilterBar>
      {error && <LoadError message={error} onRetry={reload} />}
      {!rows && !error && <RowSkeletons />}
      {rows && (
        <>
          <Table className={cn(stale && 'opacity-50')}>
            <thead>
              <tr>
                <Th className="w-16">Rank</Th>
                <Th>Name</Th>
                <Th className={number}>Last 7 days</Th>
                <Th className={number}>Problems solved</Th>
                <Th className={number}>Streak</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={cn(r.isMe && 'relative isolate')}>
                  <Td className="tabular-nums text-muted">
                    {/* Reaches past the text on both sides, so the columns stay in line with the page. */}
                    {r.isMe && <span className="absolute -inset-x-3 inset-y-0 -z-10 rounded-lg bg-accent-soft" />}
                    {r.rank}
                  </Td>
                  <Td main><PersonName person={r} linked note={r.isMe ? '(you)' : undefined} /></Td>
                  <Td label="Last 7 days" className={ranked(range === 'week')}>{r.weekCount}</Td>
                  <Td label="Problems solved" className={ranked(range === 'all')}>{r.solved}</Td>
                  <Td label="Streak" className={ranked(false)}>{r.streak} {r.streak === 1 ? 'day' : 'days'}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-6 max-w-[80ch] text-xs text-muted">
            Last 7 days counts everything logged, today included: study material, problems, daily questions, mock exams
            {INTERVIEWS_OPEN && ' and interviews,'} and forum posts under your name. Problems solved is the all-time total from Practice. A streak is days in a
            row with something logged. Equal numbers share a rank.
          </p>
        </>
      )}
    </>
  )
}
