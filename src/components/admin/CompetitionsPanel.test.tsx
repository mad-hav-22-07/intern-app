import type { Competition } from '@shared/contracts/competitions'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api, ApiError } from '@/lib/api'
import CompetitionsPanel from './CompetitionsPanel'

const listing: Competition = {
  id: 'x1',
  title: 'Winter case challenge',
  org: 'Consulting club',
  source: 'Unstop',
  roles: ['consult'],
  startsAt: '2030-01-04T18:29:00.000Z',
  durationMins: null,
  timeLabel: 'Registration closes',
  prize: null,
  team: null,
  tag: 'Case Comp',
  url: 'https://example.com/case',
}

beforeEach(() => {
  vi.spyOn(api, 'get').mockResolvedValue([listing])
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('says what is wrong and sends nothing when the form is incomplete', async () => {
  const post = vi.spyOn(api, 'post')
  render(<CompetitionsPanel />)
  await userEvent.click(screen.getByRole('button', { name: 'Add a competition' }))
  await userEvent.type(screen.getByLabelText('Official page'), 'http://example.com')
  await userEvent.click(screen.getByRole('button', { name: 'Add' }))
  expect(screen.getByText('Pick at least one role.')).toBeTruthy()
  expect(screen.getByText(/starting with https/)).toBeTruthy()
  expect(screen.getByText('Set a date and time.')).toBeTruthy()
  expect(post).not.toHaveBeenCalled()
})

test('shows and saves the date on Indian time', async () => {
  const patch = vi.spyOn(api, 'patch').mockResolvedValue({ ...listing, title: 'Renamed' })
  render(<CompetitionsPanel />)
  await userEvent.click(await screen.findByRole('button', { name: 'Edit Winter case challenge' }))
  expect((screen.getByLabelText('Date and time (IST)') as HTMLInputElement).value).toBe('2030-01-04T23:59')
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(patch).toHaveBeenCalledWith(
    '/competitions/x1',
    expect.objectContaining({ startsAt: '2030-01-04T23:59:00+05:30', prize: null, durationMins: null }),
  )
  expect(await screen.findByText('Renamed')).toBeTruthy()
})

test('keeps the listing and shows the reason when removing fails', async () => {
  vi.spyOn(api, 'delete').mockRejectedValue(new ApiError(403, 'forbidden', 'Only admins can do this.'))
  render(<CompetitionsPanel />)
  await userEvent.click(await screen.findByRole('button', { name: 'Remove Winter case challenge' }))
  await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Only admins can do this.'))
  expect(screen.getByText('Consulting club')).toBeTruthy()
})

test('removes once, however often it is pressed', async () => {
  let done = () => {}
  const del = vi.spyOn(api, 'delete').mockReturnValue(new Promise((resolve) => (done = () => resolve(undefined as never))))
  render(<CompetitionsPanel />)
  await userEvent.click(await screen.findByRole('button', { name: 'Remove Winter case challenge' }))
  await userEvent.dblClick(screen.getByRole('button', { name: 'Remove' }))
  expect(del).toHaveBeenCalledTimes(1)
  done()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  screen.getByText('No open competitions')
})
