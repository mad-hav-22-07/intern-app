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
/** With fewer, one unlucky request makes a server look slow. */
const ENOUGH_REQUESTS = 20
const FULL_MINUTES = 5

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
  meaning: string
  /** Only when something should be done, and then it says what. */
  todo?: string | false
}

const canJudge = (delay: Delay) => delay.requests >= ENOUGH_REQUESTS
const isSlow = (spent: Delay | null, median: number, slowest = Infinity) =>
  spent !== null && canJudge(spent) && (spent.median > median || spent.slowest > slowest)
/** The slowest 5%, or the slowest one where 5% isn't even one request. */
const tail = (delay: Delay) => time(canJudge(delay) ? delay.slowest : delay.longest)

function rowsOf(stats: ServerStats): Row[] {
  const { requests, errors, refused, delay, database, waking, live } = stats
  const wait = (spent: Delay | null, otherwise: string) => ({
    value: spent ? time(spent.median) : stats.routes && otherwise,
    detail: spent
      ? canJudge(spent)
        ? `slowest 5%: over ${tail(spent)}`
        : `slowest: ${tail(spent)}. Too few to judge`
      : undefined,
  })
  const amount = (n: number | null) => (n === null ? null : count(n))
  const fullMinutes = live?.databaseFullMinutes ?? 0
  const isFull = fullMinutes >= FULL_MINUTES
  const isDatabaseSlow = isSlow(database, SLOW_DATABASE)
  const slowestAddress = 'look into the slowest address in the table below, apart from the assistant.'

  return [
    {
      name: 'Requests',
      value: amount(requests),
      meaning:
        'What the site asked the server for. No number is bad, but none while people are using the site means they can’t reach the server.',
    },
    {
      name: 'Delay',
      ...wait(delay, requests ? 'None to time' : 'No requests'),
      todo:
        isSlow(delay, SLOW_MEDIAN, SLOW_TAIL) &&
        (isDatabaseSlow ? 'The database is why: see “Waiting for the database”.' : `To fix it, ${slowestAddress}`),
      meaning: `How long a typical request takes. Under ${time(SLOW_MEDIAN)} is normal, with the slowest 5% under ${time(SLOW_TAIL)}. Waking the database and the assistant’s replies take longer by nature, so they aren’t counted.`,
    },
    {
      name: 'Errors',
      value: amount(errors),
      todo:
        Boolean(errors) &&
        (stats.routes?.some((r) => r.errors > 0)
          ? 'Someone saw an error. The table below shows which address failed: that is what to fix.'
          : 'Someone saw an error because the server crashed or ran out of time. Its log in CloudWatch says why.'),
      meaning: 'Requests that failed because of us. 0 is normal.',
    },
    {
      name: 'Told to slow down',
      value: amount(refused),
      meaning:
        'Requests over a limit, such as 240 a minute from one student or the assistant’s questions for a day. The site asks them to wait, so there is nothing to do.',
    },
    ...(live
      ? [
          {
            name: 'Turned away',
            value: amount(live.turnedAway),
            todo:
              Boolean(live.turnedAway) &&
              'More people came at once than the server can take, and the rest saw an error. If you expected a crowd, raise COPIES in infra/settings.ts and release. If you didn’t, someone may be flooding the site: infra/README.md says how to switch it off.',
            meaning: 'Refused because every copy of the server was busy. 0 is normal.',
          },
        ]
      : []),
    {
      name: 'Waiting for the database',
      ...wait(database, 'Not used'),
      todo:
        isDatabaseSlow &&
        (isFull ? 'The database is full: see “Database size”.' : `Some address asks too much of the database: ${slowestAddress}`),
      meaning: `The part of the delay spent on the database. Under ${time(SLOW_DATABASE)} is normal. Waking it is counted apart.`,
    },
    ...(live
      ? [
          {
            name: 'Database woke up',
            value: live.databaseWakes === null ? null : `${count(live.databaseWakes)} ${live.databaseWakes === 1 ? 'time' : 'times'}`,
            detail: waking
              ? waking.requests === 1
                ? `1 request waited ${time(waking.longest)}`
                : `${count(waking.requests)} requests waited, typically ${time(waking.median)}, at most ${time(waking.longest)}`
              : stats.routes
                ? 'nobody had to wait'
                : undefined,
            meaning:
              'To save money it sleeps after 30 minutes without visitors, and the next visitor waits up to about 30 s. That is normal after a quiet spell, so there is nothing to do. After more than a day asleep the first try can fail, and the second then works.',
          },
          {
            name: 'Database size',
            value: live.databaseUnits === null ? null : `${live.databaseUnits} units`,
            detail: live.databasePercent === null ? undefined : `${Math.round(live.databasePercent)}% of its limit`,
            todo:
              isFull &&
              `Visitors kept it at its limit and busy for ${fullMinutes} minutes in a row, so pages may have been slow. Raise serverlessV2MaxCapacity in infra/data-stack.ts and release. Each unit costs $0.18 an hour while it is used.`,
            meaning: `The most it grew to. It grows and shrinks by itself, up to a limit we set. For some minutes after waking it always goes to 100% to get itself ready. It is marked only if visitors keep it busy there for ${FULL_MINUTES} minutes.`,
          },
          {
            name: 'Copies at once',
            value: amount(live.copies),
            meaning:
              'Each copy of the server answers one request at a time, so this grows with the visitors. We allow 40, and “Turned away” says if that was too few.',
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
                <Th>What it means</Th>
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
                      {row.todo && <Badge tone="warn">Look at this</Badge>}
                    </p>
                    {row.detail && <p className="mt-0.5 text-xs tabular-nums text-muted">{row.detail}</p>}
                  </Td>
                  <Td className="text-muted">
                    {row.todo && <p className="mb-1 max-w-[80ch] font-medium text-ink">{row.todo}</p>}
                    <p className="max-w-[80ch]">{row.meaning}</p>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>

          {stats.routes && stats.routes.length > 0 && (
            <section>
              <SectionTitle>Slowest addresses, and any that failed</SectionTitle>
              <p className="-mt-2 mb-4 max-w-[90ch] text-xs text-muted">
                Under {time(SLOW_TAIL)} is normal for the slowest 5%, except the assistant, which waits for Claude. An
                address with under {ENOUGH_REQUESTS} requests shows its slowest one, and one alone says little. The
                code behind each is in api/src/modules.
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
                      <Td className={number}>{r.delay ? time(r.delay.median) : '–'}</Td>
                      <Td className={number}>{r.delay ? tail(r.delay) : '–'}</Td>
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
