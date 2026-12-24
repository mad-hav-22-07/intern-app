import type { Delay, ServerRange, ServerStats } from '@shared/contracts/admin'
import { useState } from 'react'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { FilterBar, SectionTitle } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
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
    <>
      <FilterBar count={stats && !stale ? whereFrom(stats) : undefined}>
        <div className="w-44">
          <Select aria-label="Time range" value={range} onChange={(e) => setRange(e.target.value as ServerRange)}>
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </Select>
        </div>
        <Button className="w-24" disabled={loading} onClick={() => void reload()}>
          {loading ? 'Reading…' : 'Refresh'}
        </Button>
      </FilterBar>

      {error && (
        <div className="mb-8">
          <LoadError message={error} onRetry={reload} />
        </div>
      )}
      {!stats && !error && <RowSkeletons rows={7} />}

      {stats && !(error && stale) && (
        <div className={cn('space-y-10', stale && 'opacity-50')}>
          {stats.notes.length > 0 && (
            <ul className="space-y-1.5 rounded-xl bg-surface-2 px-4 py-3 text-sm">
              {stats.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}

          <Table>
            <thead>
              <tr>
                <Th className="w-52">Measure</Th>
                <Th className="w-56">{RANGES.find((r) => r.value === range)?.label}</Th>
                <Th>What’s normal, and what to do</Th>
              </tr>
            </thead>
            <tbody>
              {rowsOf(stats).map((row) => (
                <tr key={row.name} className="align-top">
                  <Td role="rowheader" className="font-medium">{row.name}</Td>
                  <Td>
                    <p className="flex items-center gap-2">
                      {row.value === null ? (
                        <span className="text-muted">Not read</span>
                      ) : (
                        <span className="font-semibold tabular-nums">{row.value}</span>
                      )}
                      {row.high && <Badge tone="warn">Look at this</Badge>}
                    </p>
                    {row.detail && <p className="mt-0.5 text-xs tabular-nums text-muted">{row.detail}</p>}
                  </Td>
                  <Td className="text-muted">
                    <p className="max-w-[80ch]">{row.normal}</p>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>

          {stats.routes && stats.routes.length > 0 && (
            <section>
              <SectionTitle>Slowest addresses, and any that failed</SectionTitle>
              <p className="-mt-2 mb-4 max-w-[90ch] text-xs text-muted">
                Under {time(SLOW_TAIL)} is normal for the slowest 5%, except the assistant, which waits for Claude. If
                one stands far above the rest, start with its code in api/src/modules.
              </p>
              <Table>
                <thead>
                  <tr>
                    <Th>Address</Th>
                    <Th className={number}>Requests</Th>
                    <Th className={number}>Typical</Th>
                    <Th className={number}>Slowest 5%</Th>
                    <Th className={number}>Errors</Th>
                  </tr>
                </thead>
                <tbody>
                  {stats.routes.map((r) => (
                    <tr key={r.route}>
                      <Td className="truncate font-mono text-xs" title={r.route}>{r.route}</Td>
                      <Td className={number}>{count(r.requests)}</Td>
                      <Td className={number}>{time(r.median)}</Td>
                      <Td className={number}>{time(r.slowest)}</Td>
                      <Td className={cn(number, r.errors > 0 && 'font-semibold text-danger')}>{count(r.errors)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </section>
          )}
        </div>
      )}
    </>
  )
}
