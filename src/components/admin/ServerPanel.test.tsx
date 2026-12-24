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
  delay: { median: 84, slowest: 640 },
  errors: 0,
  refused: 0,
  database: { median: 40, slowest: 16_000 },
  routes: [{ route: 'GET /api/forum/posts/:id', requests: 60, median: 90, slowest: 1240, errors: 2 }],
  live: { copies: 4, databaseUnits: 1.5, databasePercent: 37.5 },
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
  expect((await row('Waiting for the database')).getByText('slowest 5%: over 16 s')).toBeTruthy()
  expect((await row('Database size')).getByText('38% of its limit')).toBeTruthy()
  expect(screen.getByText(/Read at 5:30 pm from CloudWatch/)).toBeTruthy()
  expect(screen.queryByText('Look at this')).toBeNull()
  expect(get).toHaveBeenCalledWith('/admin/server?range=hour')
})

test('marks what is out of the ordinary', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ ...stats, errors: 3, delay: { median: 84, slowest: 2600 } })
  render(<ServerPanel />)
  expect((await row('Errors')).getByText('Look at this')).toBeTruthy()
  expect((await row('Delay')).getByText('Look at this')).toBeTruthy()
  expect((await row('Requests')).queryByText('Look at this')).toBeNull()
})

test('a number that could not be read is not shown as zero', async () => {
  const note = 'The request log can’t be read. Give the API’s role logs:StartQuery.'
  vi.spyOn(api, 'get').mockResolvedValue({ ...stats, errors: null, delay: null, database: null, routes: null, notes: [note] })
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
