import { CLAUDE_ROUTES, ENOUGH_REQUESTS, isSlowRoute, SLOW, type Delay, type ServerRange, type ServerStats } from '@shared/contracts/admin'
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

/** From here to `ENOUGH_REQUESTS`, a new copy starting can explain some of the delay, but not seconds of it. */
const FEW_REQUESTS = 5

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

const waitsForClaude = (route: string) => CLAUDE_ROUTES.includes(route)
const canJudge = (delay: Delay) => delay.requests >= ENOUGH_REQUESTS
const isSlow = (spent: Delay | null, median: number, slowest = Infinity) =>
  spent !== null &&
  (canJudge(spent)
    ? spent.median > median || spent.slowest > slowest
    : spent.requests >= FEW_REQUESTS && spent.median > SLOW.slowest)
/** The slowest 5%, or the slowest one where 5% isn't even one request. */
const tail = (delay: Delay) => time(canJudge(delay) ? delay.slowest : delay.longest)

/** Says nothing of requests that gave up on a sleeping database: that has its own row. */
function errorsTodo({ errors, routes, waking }: ServerStats) {
  if (!errors) return false
  const total = (some: typeof routes) => (some ?? []).reduce((sum, r) => sum + r.errors, 0)
  const byAddress = total(routes)
  const byClaude = total(routes?.filter((r) => waitsForClaude(r.route)) ?? null)
  const crashed = errors - byAddress - (waking?.gaveUp ?? 0)
  const why = 'the server crashed or ran out of time. Its log in CloudWatch says why.'
  if (byAddress === 0) return crashed > 0 && `Someone saw an error because ${why}`
  const ours = byAddress > byClaude && 'The table below shows which address failed: that is what to fix.'
  const claude =
    byClaude > 0 &&
    `${count(byClaude)} ${byClaude === 1 ? 'was' : 'were'} at an address that waits for Claude. The log says if it passes by itself, or if the key or the credits are the reason.`
  const others = crashed > 0 && `${count(crashed)} more ${crashed === 1 ? 'is' : 'are'} not in the table, because ${why}`
  return ['Someone saw an error.', ours, claude, others].filter(Boolean).join(' ')
}

function wakingDetail({ askedAgain, waited, gaveUp }: NonNullable<ServerStats['waking']>) {
  const again = askedAgain && `the site asked again ${count(askedAgain)} ${askedAgain === 1 ? 'time' : 'times'}`
  const held =
    waited &&
    (waited.requests === 1
      ? `1 request waited ${time(waited.longest)}`
      : `${count(waited.requests)} requests waited, typically ${time(waited.median)}, at most ${time(waited.longest)}`)
  return [again, held, gaveUp && `${count(gaveUp)} of these gave up`].filter(Boolean).join('. ')
}

function rowsOf(stats: ServerStats): Row[] {
  const { requests, errors, refused, delay, database, waking, live } = stats
  const gaveUp = waking?.gaveUp ?? 0
  const wait = (spent: Delay | null, otherwise: string) => ({
    value: spent ? time(spent.median) : stats.routes && otherwise,
    detail: spent
      ? canJudge(spent)
        ? `slowest 5%: over ${tail(spent)}`
        : `slowest: ${tail(spent)}. Too few to judge the slowest 5%`
      : undefined,
  })
  const amount = (n: number | null) => (n === null ? null : count(n))
  const isDatabaseSlow = isSlow(database, SLOW.database)
  const slowestAddress = stats.routes?.some(isSlowRoute)
    ? 'look into the addresses marked in the table below.'
    : 'look into the slowest address in the table below that doesn’t wait for Claude.'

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
        isSlow(delay, SLOW.median, SLOW.slowest) &&
        (isDatabaseSlow ? 'The database is why: see “Waiting for the database”.' : `To fix it, ${slowestAddress}`),
      meaning: `How long a typical request takes. Under ${time(SLOW.median)} is normal, with the slowest 5% under ${time(SLOW.slowest)}. With only ${FEW_REQUESTS} to ${ENOUGH_REQUESTS - 1} requests it is marked if a typical one takes over ${time(SLOW.slowest)}, and with fewer not at all. Waking the database and waiting for Claude take longer by nature, so they aren’t counted.`,
    },
    {
      name: 'Errors',
      value: amount(errors),
      detail: gaveUp ? `${count(gaveUp)} gave up while the database was waking` : undefined,
      todo: errorsTodo(stats),
      meaning: `Requests that failed because of us or of Claude. 0 is normal. If a reply of the assistant or the interviewer breaks off once it has begun, only the log says so. A student who closes the page is no error.${gaveUp ? ' For those that gave up, see “Database woke up”.' : ''}`,
    },
    {
      name: 'Told to slow down',
      value: amount(refused),
      meaning:
        'Requests over a limit, such as 240 a minute from one student, or a day’s questions to the assistant, checked answers and interviews. The site asks them to wait, so there is nothing to do.',
    },
    ...(live
      ? [
          {
            name: 'Turned away',
            value: amount(live.turnedAway),
            todo:
              Boolean(live.turnedAway) &&
              'More people came at once than the server can take. The site asks again up to 3 times, so most of them only waited longer, but some may have seen an error. If you expected a crowd, raise COPIES in infra/settings.ts and release. If you didn’t, someone may be flooding the site: infra/README.md says how to switch it off.',
            meaning: 'Refused because every copy of the server was busy. 0 is normal.',
          },
        ]
      : []),
    {
      name: 'Waiting for the database',
      ...wait(database, 'Not used'),
      todo:
        isDatabaseSlow &&
        (live?.databaseFullMinutes ? 'The database is full: see “Database size”.' : `Some address asks too much of the database: ${slowestAddress}`),
      meaning: `The part of the delay spent on the database. Under ${time(SLOW.database)} is normal, and few requests are judged as for the delay. Waking it is counted apart.`,
    },
    ...(live || waking
      ? [
          {
            name: 'Database woke up',
            value: live?.databaseWakes == null ? null : `${count(live.databaseWakes)} ${live.databaseWakes === 1 ? 'time' : 'times'}`,
            detail: waking
              ? wakingDetail(waking)
              : stats.routes
                ? 'nobody had to wait'
                : undefined,
            todo:
              waking?.stillAsleep &&
              'Nobody has got through to the database since it was last found asleep. Wait two minutes and press Refresh. If this is still marked, the database isn’t waking: open it in RDS, in the AWS console, and look at its events.',
            meaning: `To save money it sleeps after 30 minutes without visitors. A page left open counts as one for the first 30 minutes. The next visitor waits up to about 30 s.${
              waking?.stillAsleep
                ? ''
                : ' That is normal after a quiet spell, so there is nothing to do. The site asks again every few seconds, for a minute.'
            }`,
          },
        ]
      : []),
    ...(live
      ? [
          {
            name: 'Database size',
            value: live.databaseUnits === null ? null : `${live.databaseUnits} units`,
            detail: live.databasePercent === null ? undefined : `${Math.round(live.databasePercent)}% of its limit`,
            todo:
              Boolean(live.databaseFullMinutes) &&
              `Visitors kept it at its limit and busy for ${count(live.databaseFullMinutes!)} minutes, so pages may have been slow. Raise serverlessV2MaxCapacity in infra/data-stack.ts and release. Each unit costs $0.18 an hour while it is used.`,
            meaning:
              'The most it grew to. It grows and shrinks by itself, up to a limit we set. For some minutes after waking it always goes to 100% to get itself ready. It is marked only if visitors keep it busy there for 5 of any 10 minutes.',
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
                  <Td main role="rowheader" className="font-medium">{row.name}</Td>
                  <Td className="max-lg:basis-full">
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
                  <Td className="text-muted max-lg:basis-full">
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
                Under {time(SLOW.median)} is normal for a typical request and under {time(SLOW.slowest)} for the slowest 5%,
                except where it says that the address waits for Claude. An address with under {ENOUGH_REQUESTS} requests shows
                its slowest one and isn’t marked as slow, because one alone says little. The code behind each is in
                api/src/modules.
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
                    <tr key={r.route} className="align-top">
                      <Td main>
                        <p className="flex items-center gap-2">
                          <span className="truncate font-mono text-xs" title={r.route}>{r.route}</span>
                          {isSlowRoute(r) && <Badge tone="warn" className="shrink-0">Look at this</Badge>}
                        </p>
                        {waitsForClaude(r.route) && <p className="mt-0.5 text-xs text-muted">Waits for Claude</p>}
                        {isSlowRoute(r) && (
                          <p className="mt-0.5 text-xs">
                            {r.delay!.median > SLOW.median ? 'Slow for most requests. ' : 'Slow for some requests. '}
                            {stats.live?.databaseFullMinutes
                              ? 'The database was full: see to “Database size” first, then look here again.'
                              : 'Look into its code, starting with what it asks the database.'}
                          </p>
                        )}
                      </Td>
                      <Td label="Requests" className={number}>{count(r.requests)}</Td>
                      <Td label="Typical" className={number}>{r.delay ? time(r.delay.median) : '–'}</Td>
                      <Td label="Slowest 5%" className={number}>{r.delay ? tail(r.delay) : '–'}</Td>
                      <Td label="Errors" className={cn(number, r.errors > 0 && 'font-semibold text-danger')}>{count(r.errors)}</Td>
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
