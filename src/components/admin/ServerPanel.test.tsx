import type { ServerStats } from '@shared/contracts/admin'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { api, ApiError } from '@/lib/api'
import ServerPanel from './ServerPanel'

const stats: ServerStats = {
  source: 'cloudwatch',
  readAt: '2026-12-30T12:00:30.000Z',
  since: '2026-12-30T11:00:00.000Z',
  requests: 1240,
  delay: { requests: 1190, median: 84, slowest: 640, longest: 2900 },
  errors: 0,
  refused: 0,
  database: { requests: 1100, median: 40, slowest: 310, longest: 2500 },
  waking: { requests: 3, median: 9000, slowest: 19_000, longest: 19_000 },
  routes: [
    { route: 'GET /api/forum/posts/:id', requests: 60, errors: 2, delay: { requests: 58, median: 90, slowest: 1240, longest: 2900 } },
    { route: 'GET /api/friends', requests: 3, errors: 0, delay: { requests: 3, median: 71, slowest: 71, longest: 438 } },
    { route: 'GET /api/me', requests: 1, errors: 1, delay: null },
  ],
  live: { copies: 4, turnedAway: 0, databaseWakes: 2, databaseUnits: 1.5, databasePercent: 37.5, databaseFullMinutes: 0 },
  notes: [],
}

const row = async (name: string) => within((await screen.findByRole('rowheader', { name })).closest('tr')!)

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test('says how the server is doing, where the numbers came from and when', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue(stats)
  render(<ServerPanel />)
  expect((await row('Delay')).getByText('84 ms')).toBeTruthy()
  expect((await row('Waiting for the database')).getByText('slowest 5%: over 310 ms')).toBeTruthy()
  const woke = await row('Database woke up')
  expect(woke.getByText('2 times')).toBeTruthy()
  expect(woke.getByText('3 requests waited, typically 9 s, at most 19 s')).toBeTruthy()
  expect((await row('Database size')).getByText('38% of its limit')).toBeTruthy()
  expect(screen.getByText(/Read at 5:30 pm from CloudWatch/)).toBeTruthy()
  expect(screen.queryByText('Look at this')).toBeNull()
  expect(get).toHaveBeenCalledWith('/admin/server?range=hour')
})

/** The hour the owner asked about: a wake, four requests, and nothing wrong. `cloudwatch.test.ts` works it out. */
const quietHour: ServerStats = {
  ...stats,
  requests: 4,
  delay: { requests: 3, median: 96, slowest: 438, longest: 438 },
  database: { requests: 3, median: 41, slowest: 328, longest: 328 },
  waking: { requests: 1, median: 15_200, slowest: 15_200, longest: 15_200 },
  routes: [],
  live: { copies: 2, turnedAway: 0, databaseWakes: 1, databaseUnits: 2, databasePercent: 100, databaseFullMinutes: 0 },
}

test('a quiet hour with a wake in it has nothing to look at', async () => {
  vi.spyOn(api, 'get').mockResolvedValue(quietHour)
  render(<ServerPanel />)
  expect((await row('Delay')).getByText('slowest: 438 ms. Too few to judge')).toBeTruthy()
  expect((await row('Waiting for the database')).getByText('slowest: 328 ms. Too few to judge')).toBeTruthy()
  const woke = await row('Database woke up')
  expect(woke.getByText('1 time')).toBeTruthy()
  expect(woke.getByText('1 request waited 15 s')).toBeTruthy()
  expect((await row('Database size')).getByText('100% of its limit')).toBeTruthy()
  expect(screen.queryByText('Look at this')).toBeNull()
})

const marked = () =>
  screen.queryAllByText('Look at this').map((mark) => within(mark.closest('tr')!).getByRole('rowheader').textContent)

test.each<[string, Partial<ServerStats>, string[], RegExp]>([
  ['fails', { errors: 3 }, ['Errors'], /which address failed: that is what to fix/],
  ['is slow for a few', { delay: { ...stats.delay!, slowest: 2600 } }, ['Delay'], /slowest address in the table below/],
  [
    'is slow for everyone, because of the database',
    { delay: { requests: 20, median: 900, slowest: 1500, longest: 1600 }, database: { requests: 20, median: 700, slowest: 1200, longest: 1300 } },
    ['Delay', 'Waiting for the database'],
    /Some address asks too much/,
  ],
  ['crashed', { errors: 1, routes: [] }, ['Errors'], /crashed or ran out of time/],
  [
    'is slow because the database is full',
    { database: { requests: 900, median: 700, slowest: 1200, longest: 1300 }, live: { ...stats.live!, databaseFullMinutes: 5 } },
    ['Waiting for the database', 'Database size'],
    /The database is full: see “Database size”/,
  ],
  ['has no copies left', { live: { ...stats.live!, turnedAway: 12 } }, ['Turned away'], /raise COPIES/],
  ['has a full database', { live: { ...stats.live!, databasePercent: 100, databaseFullMinutes: 12 } }, ['Database size'], /12 minutes in a row.*Raise serverlessV2MaxCapacity/],
])('a server that %s is marked, with what to do', async (_what, wrong, rows, todo) => {
  vi.spyOn(api, 'get').mockResolvedValue({ ...stats, ...wrong })
  render(<ServerPanel />)
  expect(await screen.findByText(todo)).toBeTruthy()
  expect(marked()).toEqual(rows)
})

test('what needs nothing done is never marked: a student told to slow down, a long wake, a short full spell', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    ...stats,
    refused: 40,
    waking: { requests: 30, median: 19_000, slowest: 34_000, longest: 34_000 },
    delay: { requests: 19, median: 900, slowest: 9000, longest: 9000 },
    live: { ...stats.live!, databasePercent: 100, databaseFullMinutes: 4 },
  })
  render(<ServerPanel />)
  expect((await row('Told to slow down')).getByText('40')).toBeTruthy()
  expect(marked()).toEqual([])
})

test('an address with few requests shows its slowest one, and one that only woke the database shows no time', async () => {
  vi.spyOn(api, 'get').mockResolvedValue(stats)
  render(<ServerPanel />)
  await screen.findByText('GET /api/me')
  const cells = (address: string) =>
    within(screen.getByText(address).closest('tr')!).getAllByRole('cell').slice(1).map((cell) => cell.textContent)
  expect(cells('GET /api/forum/posts/:id')).toEqual(['60', '90 ms', '1.2 s', '2'])
  expect(cells('GET /api/friends')).toEqual(['3', '71 ms', '438 ms', '0'])
  expect(cells('GET /api/me')).toEqual(['1', '–', '–', '1'])
})

test('a number that could not be read is not shown as zero', async () => {
  const note = 'The request log can’t be read. Give the API’s role logs:StartQuery.'
  vi.spyOn(api, 'get').mockResolvedValue({ ...stats, errors: null, delay: null, database: null, waking: null, routes: null, notes: [note] })
  render(<ServerPanel />)
  expect(await screen.findByText(note)).toBeTruthy()
  expect((await row('Errors')).getByText('Not read')).toBeTruthy()
  expect((await row('Delay')).getByText('Not read')).toBeTruthy()
})

test('asks again only when told to', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue(stats)
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<ServerPanel />)
  await screen.findByText('84 ms')
  await vi.advanceTimersByTimeAsync(3_600_000)
  window.dispatchEvent(new Event('focus'))
  expect(get).toHaveBeenCalledTimes(1)

  await user.click(screen.getByRole('button', { name: 'Refresh' }))
  await user.selectOptions(screen.getByLabelText('Time range'), 'Last 7 days')
  expect(get.mock.calls.map(([path]) => path)).toEqual([
    '/admin/server?range=hour',
    '/admin/server?range=hour',
    '/admin/server?range=week',
  ])
})

test('old numbers do not stand in for a range that failed', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue(stats)
  render(<ServerPanel />)
  await screen.findByText('84 ms')
  get.mockRejectedValue(new ApiError(500, 'server_error', 'Something broke on our side. Try again.'))
  await userEvent.selectOptions(screen.getByLabelText('Time range'), 'Last 7 days')
  expect((await screen.findByRole('alert')).textContent).toContain('Something broke on our side')
  expect(screen.queryByText('84 ms')).toBeNull()
})
