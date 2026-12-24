import type { Delay, ServerRange, ServerStats } from '@shared/contracts/admin'
import { useState } from 'react'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { TD, TH } from '@/components/friends/table'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHead } from '@/components/ui/Card'
import { Tabs } from '@/components/ui/Tabs'
import { istDate, istTime } from '@/data/competitions'
import { cn } from '@/lib/cn'
import { useNumbers } from './useNumbers'

const RANGES: { value: ServerRange; label: string }[] = [
  { value: 'hour', label: 'Last hour' },
  { value: 'day', label: 'Last 24 hours' },
  { value: 'week', label: 'Last 7 days' },
]

const SLOW_MEDIAN = 300
const SLOW_TAIL = 2000
const SLOW_DATABASE = 200
const FULL_DATABASE = 80

const count = (n: number) => n.toLocaleString('en-IN')

/** 84 ms, 1.2 s, 16 s */
function time(ms: number): string {
  if (ms < 1000) return `${ms} ms`
  return `${(ms / 1000).toLocaleString('en-IN', { maximumFractionDigits: ms < 10_000 ? 1 : 0 })} s`
}

type Row = {
  name: string
  /** Null when it couldn't be read. */
  value: string | null
  detail?: string
  high?: boolean
  normal: string
}

function rowsOf(stats: ServerStats): Row[] {
  const { requests, errors, refused, live } = stats
  const wait = (delay: Delay | null, otherwise: string | null) => ({
    value: delay ? time(delay.median) : otherwise,
    detail: delay ? `slowest 5%: over ${time(delay.slowest)}` : undefined,
  })
  const amount = (n: number | null) => (n === null ? null : count(n))

  return [
    {
      name: 'Requests',
      value: amount(requests),
      normal: 'No number here is bad. None while people are using the site means they can’t reach the server.',
    },
    {
      name: 'Delay',
      ...wait(stats.delay, requests === 0 ? 'No requests' : null),
      high: stats.delay ? stats.delay.median > SLOW_MEDIAN || stats.delay.slowest > SLOW_TAIL : false,
      normal: `Under ${time(SLOW_MEDIAN)} is normal, with the slowest 5% under ${time(SLOW_TAIL)}. If it’s higher, start with the slowest address below.`,
    },
    {
      name: 'Errors',
      value: amount(errors),
      high: Boolean(errors),
      normal:
        '0 is normal. The table below shows the address that failed. If none is marked, the server crashed or ran out of time. Its log says why.',
    },
    {
      name: 'Busy or refused',
      value: amount(refused),
      high: Boolean(refused),
      normal:
        '0 is normal. A few come from one student sending over 240 requests in a minute. Many means AWS ran out of copies, and we need to ask it for a higher limit.',
    },
    {
      name: 'Waiting for the database',
      ...wait(stats.database, stats.routes ? 'Not used' : null),
      high: stats.database ? stats.database.median > SLOW_DATABASE : false,
      normal: `Under ${time(SLOW_DATABASE)} per request is normal. 15 to 30 s means it was asleep and had to wake, which is fine after a quiet spell.`,
    },
    ...(live
      ? [
          {
            name: 'Copies at once',
            value: amount(live.copies),
            normal:
              'Each copy answers one request at a time, so this follows load. AWS usually allows 1,000, shared with everything else in the account.',
          },
          {
            name: 'Database size',
            value: live.databaseUnits === null ? null : `${live.databaseUnits} units`,
            detail: live.databasePercent === null ? undefined : `${Math.round(live.databasePercent)}% of its limit`,
            high: (live.databasePercent ?? 0) > FULL_DATABASE,
            normal: `The most it used. Under ${FULL_DATABASE}% is normal. At 100% pages slow down: raise its maximum. 0 means it slept throughout.`,
          },
        ]
      : []),
  ]
}

function whereFrom({ source, readAt, since }: ServerStats) {
  if (source === 'cloudwatch') return `Read at ${istTime(readAt)} from CloudWatch, which runs a minute or two behind.`
  return `Read at ${istTime(readAt)} from this server’s memory, counted since ${istDate(since)}, ${istTime(since)}.`
}

export default function ServerPanel() {
  const [range, setRange] = useState<ServerRange>('hour')
  const { data: stats, stale, loading, error, reload } = useNumbers<ServerStats>(`/admin/server?range=${range}`)
  const number = 'w-32 text-right tabular-nums'

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Tabs size="sm" label="Time range" value={range} onChange={setRange} items={RANGES} />
        <p className="ml-auto text-xs text-muted">{stats && !stale && whereFrom(stats)}</p>
        <Button size="sm" className="w-20" disabled={loading} onClick={() => void reload()}>
          {loading ? 'Reading…' : 'Refresh'}
        </Button>
      </div>

      {error && <LoadError message={error} onRetry={reload} />}
      {!stats && !error && <RowSkeletons rows={7} />}

      {stats && !(error && stale) && (
        <div className={cn('space-y-6', stale && 'opacity-50')}>
          {stats.notes.length > 0 && (
            <ul className="space-y-1.5 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm">
              {stats.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}

          <Card>
            <table className="w-full table-fixed text-sm">
              <thead className="border-b border-line">
                <tr>
                  <th className={cn(TH, 'w-52')}>Measure</th>
                  <th className={cn(TH, 'w-56')}>{RANGES.find((r) => r.value === range)?.label}</th>
                  <th className={TH}>What’s normal, and what to do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rowsOf(stats).map((row) => (
                  <tr key={row.name}>
                    <th scope="row" className={cn(TD, 'text-left align-top font-medium')}>{row.name}</th>
                    <td className={cn(TD, 'align-top')}>
                      <p className="flex items-center gap-2">
                        {row.value === null ? (
                          <span className="text-muted">Not read</span>
                        ) : (
                          <span className="font-semibold tabular-nums">{row.value}</span>
                        )}
                        {row.high && <Badge tone="warn">Look at this</Badge>}
                      </p>
                      {row.detail && <p className="mt-0.5 text-xs tabular-nums text-muted">{row.detail}</p>}
                    </td>
                    <td className={cn(TD, 'align-top text-muted')}>{row.normal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {stats.routes && stats.routes.length > 0 && (
            <Card>
              <CardHead
                title="Slowest addresses, and any that failed"
                sub={`Under ${time(SLOW_TAIL)} is normal for the slowest 5%, except Blue Book questions, which wait for the AI. If one stands far above the rest, start with its code in api/src/modules.`}
              />
              <table className="mt-2 w-full table-fixed text-sm">
                <thead className="border-b border-line">
                  <tr>
                    <th className={TH}>Address</th>
                    <th className={cn(TH, number)}>Requests</th>
                    <th className={cn(TH, number)}>Typical</th>
                    <th className={cn(TH, number)}>Slowest 5%</th>
                    <th className={cn(TH, number)}>Errors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {stats.routes.map((r) => (
                    <tr key={r.route}>
                      <td className={cn(TD, 'truncate font-mono text-xs')} title={r.route}>{r.route}</td>
                      <td className={cn(TD, number)}>{count(r.requests)}</td>
                      <td className={cn(TD, number)}>{time(r.median)}</td>
                      <td className={cn(TD, number)}>{time(r.slowest)}</td>
                      <td className={cn(TD, number, r.errors > 0 && 'font-semibold text-danger')}>{count(r.errors)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
