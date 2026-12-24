import { useState } from 'react'
import type { LeaderboardRow } from '@shared/contracts/friends'
import { Card } from '@/components/ui/Card'
import { Tabs } from '@/components/ui/Tabs'
import { cn } from '@/lib/cn'
import { PersonName } from './PersonName'
import { LoadError, RowSkeletons } from './Status'
import { TD, TH } from './table'
import { useApi } from './useApi'

export function Leaderboard() {
  const [range, setRange] = useState<'week' | 'all'>('week')
  const { data: rows, stale, error, reload } = useApi<LeaderboardRow[]>(`/friends/leaderboard?range=${range}`)
  const me = rows?.find((r) => r.isMe)
  const number = 'w-36 text-right tabular-nums'
  const ranked = (on: boolean) => cn(TD, number, 'text-sm', on ? 'font-semibold' : 'text-muted')

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-xs leading-relaxed text-muted">
        Last 7 days counts everything logged, today included: resources, problems, daily challenges,
        mock exams and forum posts under your name. Problems solved is the all-time total from Practice. A streak is
        days in a row with something logged. Equal numbers share a rank.
      </p>
      <div className="flex items-center justify-between gap-4">
        <Tabs
          size="sm"
          label="Rank by"
          value={range}
          onChange={setRange}
          items={[
            { value: 'week', label: 'Last 7 days' },
            { value: 'all', label: 'Problems solved' },
          ]}
        />
        {me && !stale && <p className="text-sm">You're ranked {me.rank} of {rows?.length}</p>}
      </div>
      {error && <LoadError message={error} onRetry={reload} />}
      {!rows ? (
        !error && <RowSkeletons />
      ) : (
        <Card className={cn(stale && 'opacity-50')}>
          <table className="w-full table-fixed">
            <thead className="border-b border-line">
              <tr>
                <th className={`${TH} w-20`}>Rank</th>
                <th className={TH}>Name</th>
                <th className={`${TH} ${number}`}>Last 7 days</th>
                <th className={`${TH} ${number}`}>Problems solved</th>
                <th className={`${TH} ${number}`}>Streak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className={cn(r.isMe && 'bg-accent-soft')}>
                  <td className={`${TD} text-sm tabular-nums text-muted`}>{r.rank}</td>
                  <td className={TD}><PersonName person={r} linked note={r.isMe ? '(you)' : undefined} /></td>
                  <td className={ranked(range === 'week')}>{r.weekCount}</td>
                  <td className={ranked(range === 'all')}>{r.solved}</td>
                  <td className={ranked(false)}>{r.streak} {r.streak === 1 ? 'day' : 'days'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
