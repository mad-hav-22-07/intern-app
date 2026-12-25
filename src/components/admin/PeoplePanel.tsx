import type { PeopleStats } from '@shared/contracts/admin'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { Button } from '@/components/ui/Button'
import { FilterBar, SectionTitle } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
import { istDate, istTime } from '@/data/competitions'
import { DayChart } from './DayChart'
import { useNumbers } from './useNumbers'

const count = (n: number) => n.toLocaleString('en-IN')

const FEATURES = [
  ['Forum posts', 'posts'],
  ['Forum comments', 'comments'],
  ['New friendships', 'friendships'],
  ['Challenges sent', 'challenges'],
  ['Questions sent to the assistant', 'aiQuestions'],
] as const

function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <div className="border-l border-line pl-5 first:border-0 first:pl-0 max-lg:border-0 max-lg:pl-0">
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
    <>
      <FilterBar count={`Read at ${istTime(stats.readAt)}`}>
        <Button className="w-24" disabled={loading} onClick={() => void reload()}>
          {loading ? 'Reading…' : 'Refresh'}
        </Button>
        <p className="pl-1 text-sm text-muted max-sm:basis-full! max-sm:pl-0">
          Active means something counted toward the daily goal that day. Only looking around doesn’t count.
        </p>
      </FilterBar>
      {failed && <div className="mb-8">{failed}</div>}

      <div className="space-y-10">
        <dl className="grid grid-cols-5 gap-x-5 max-lg:grid-cols-2 max-lg:gap-y-5">
          <Stat label="Students" value={joined.total} detail={`${count(active.total)} have been active`} />
          <Stat label="Joined today" value={joined.today} />
          <Stat label="Joined in the last 7 days" value={joined.week} />
          <Stat label="Active today" value={active.today} />
          <Stat label="Active in the last 7 days" value={active.week} />
        </dl>

        <section>
          <div className="grid grid-cols-2 gap-14 max-lg:grid-cols-1">
            <DayChart title="Joined each day" days={days.map((d) => ({ day: d.day, value: d.joined }))} />
            <DayChart title="Active each day" days={days.map((d) => ({ day: d.day, value: d.active }))} />
          </div>
          <details className="mt-5 text-sm">
            <summary className="w-fit text-xs font-medium text-muted hover:text-ink">Show these 30 days as a table</summary>
            <Table className="mt-4 max-w-lg">
              <thead>
                <tr>
                  <Th>Day</Th>
                  <Th className="w-28 text-right">Joined</Th>
                  <Th className="w-28 text-right">Active</Th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {[...days].reverse().map((d) => (
                  <tr key={d.day}>
                    <Td main>{istDate(d.day)}</Td>
                    <Td label="Joined" className="text-right">{d.joined}</Td>
                    <Td label="Active" className="text-right">{d.active}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </details>
        </section>

        <section>
          <SectionTitle>What they used</SectionTitle>
          <Table>
            <thead>
              <tr>
                <Th>Feature</Th>
                <Th className={right}>Today</Th>
                <Th className={right}>Last 7 days</Th>
                <Th className={right}>All time</Th>
              </tr>
            </thead>
            <tbody>
              {FEATURES.map(([label, key]) => (
                <tr key={key}>
                  <Td main>{label}</Td>
                  <Td label="Today" className={right}>{count(stats[key].today)}</Td>
                  <Td label="Last 7 days" className={right}>{count(stats[key].week)}</Td>
                  <Td label="All time" className={right}>{count(stats[key].total)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      </div>
    </>
  )
}
