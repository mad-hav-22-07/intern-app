import type { PeopleStats } from '@shared/contracts/admin'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { TD, TH } from '@/components/friends/table'
import { Button } from '@/components/ui/Button'
import { Card, CardHead } from '@/components/ui/Card'
import { istDate, istTime } from '@/data/competitions'
import { cn } from '@/lib/cn'
import { DayChart } from './DayChart'
import { useNumbers } from './useNumbers'

const count = (n: number) => n.toLocaleString('en-IN')

const FEATURES = [
  ['Forum posts', 'posts'],
  ['Forum comments', 'comments'],
  ['New friendships', 'friendships'],
  ['Challenges sent', 'challenges'],
  ['Blue Book questions sent to the AI', 'aiQuestions'],
] as const

function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-semibold">{count(value)}</dd>
      {detail && <dd className="mt-0.5 text-xs text-muted">{detail}</dd>}
    </div>
  )
}

export default function PeoplePanel() {
  const { data: stats, loading, error, reload } = useNumbers<PeopleStats>('/admin/people')
  const failed = error && <LoadError message={error} onRetry={reload} />
  if (!stats) return failed || <RowSkeletons rows={6} />

  const { joined, active, days } = stats
  const right = 'w-36 text-right tabular-nums'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-6">
        <p className="text-sm text-muted">
          Active means something counted toward the daily goal that day. Only looking around doesn’t count.
        </p>
        <div className="flex shrink-0 items-center gap-3">
          <p className="text-xs text-muted">Read at {istTime(stats.readAt)}</p>
          <Button size="sm" className="w-20" disabled={loading} onClick={() => void reload()}>
            {loading ? 'Reading…' : 'Refresh'}
          </Button>
        </div>
      </div>
      {failed}

      <Card>
        <dl className="grid grid-cols-5 divide-x divide-line">
          <Stat label="Students" value={joined.total} detail={`${count(active.total)} have been active`} />
          <Stat label="Joined today" value={joined.today} />
          <Stat label="Joined in the last 7 days" value={joined.week} />
          <Stat label="Active today" value={active.today} />
          <Stat label="Active in the last 7 days" value={active.week} />
        </dl>
      </Card>

      <Card className="p-5">
        <div className="grid grid-cols-2 gap-10">
          <DayChart title="Joined each day" days={days.map((d) => ({ day: d.day, value: d.joined }))} />
          <DayChart title="Active each day" days={days.map((d) => ({ day: d.day, value: d.active }))} />
        </div>
        <details className="mt-4 text-sm">
          <summary className="w-fit text-xs font-medium text-muted hover:text-ink">Show these 30 days as a table</summary>
          <table className="mt-3 w-full max-w-lg">
            <thead className="border-b border-line">
              <tr>
                <th className="py-1.5 text-left text-xs font-medium text-muted">Day</th>
                <th className="w-28 py-1.5 text-right text-xs font-medium text-muted">Joined</th>
                <th className="w-28 py-1.5 text-right text-xs font-medium text-muted">Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft tabular-nums">
              {[...days].reverse().map((d) => (
                <tr key={d.day}>
                  <td className="py-1.5">{istDate(d.day)}</td>
                  <td className="py-1.5 text-right">{d.joined}</td>
                  <td className="py-1.5 text-right">{d.active}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Card>

      <Card>
        <CardHead title="What they used" />
        <table className="mt-2 w-full table-fixed text-sm">
          <thead className="border-b border-line">
            <tr>
              <th className={TH}>Feature</th>
              <th className={cn(TH, right)}>Today</th>
              <th className={cn(TH, right)}>Last 7 days</th>
              <th className={cn(TH, right)}>All time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {FEATURES.map(([label, key]) => (
              <tr key={key}>
                <td className={TD}>{label}</td>
                <td className={cn(TD, right)}>{count(stats[key].today)}</td>
                <td className={cn(TD, right)}>{count(stats[key].week)}</td>
                <td className={cn(TD, right)}>{count(stats[key].total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
