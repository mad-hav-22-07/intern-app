import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { dayKey, type Competition } from '@/data/competitions'
import Competitions from './Competitions'

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()
const listing = (title: string, over: Partial<Competition>): Competition => ({
  id: title,
  title,
  org: 'A club',
  source: 'Unstop',
  url: 'https://example.com',
  startsAt: inDays(1),
  timeLabel: 'Registration closes',
  roles: ['sde'],
  tag: 'Contest',
  team: null,
  prize: null,
  durationMins: null,
  ...over,
})
const coding = listing('Coding contest', {})
const cases = listing('Case contest', { roles: ['consult'], tag: 'Case Comp' })

let contests: { all: Competition[]; feeds: { status: string; label: string }[]; error: string | null; loading: boolean; refresh: () => void }
let registered: string[]
const toggleRegistered = vi.fn()
vi.mock('@/hooks/useContests', () => ({ useContests: () => contests }))
vi.mock('@/context/AppContext', () => ({
  useApp: () => ({ profile: { id: 'u1', targetRoles: ['sde'] }, registered, toggleRegistered }),
}))

beforeEach(() => {
  contests = { all: [coding, cases], feeds: [], error: null, loading: false, refresh: vi.fn() }
  registered = []
})
afterEach(cleanup)

const open = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/competitions${search}`]}>
      <Competitions />
    </MemoryRouter>,
  )

test('opens on the current role, and one control shows every role', async () => {
  open()
  screen.getByRole('link', { name: 'Coding contest' })
  expect(screen.queryByRole('link', { name: 'Case contest' })).toBeNull()
  await userEvent.selectOptions(screen.getByLabelText('Role'), 'All roles')
  screen.getByRole('link', { name: 'Case contest' })
  screen.getByRole('link', { name: 'Coding contest' })
})

test('a day on the calendar shows what is saved for it, for any role', async () => {
  registered = [cases.id]
  open()
  const date = Number(dayKey(cases.startsAt).slice(8))
  if (!screen.queryByRole('button', { name: `${date}, 1 open, 1 on your calendar` })) {
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }))
  }
  await userEvent.click(screen.getByRole('button', { name: `${date}, 1 open, 1 on your calendar` }))
  screen.getByRole('link', { name: 'Case contest' })
  await userEvent.click(screen.getByRole('button', { name: 'Remove Case contest from my calendar', pressed: true }))
  expect(toggleRegistered).toHaveBeenCalledWith(cases.id)
})

test('when one source fails it says which, keeps the rest and can try again', async () => {
  contests.feeds = [{ status: 'error', label: 'Codeforces' }]
  open()
  screen.getByText('Codeforces contests didn’t load.')
  screen.getByRole('link', { name: 'Coding contest' })
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(contests.refresh).toHaveBeenCalled()
})

test('says where LeetCode’s dates come from when its list didn’t load', () => {
  contests.feeds = [{ status: 'computed', label: 'LeetCode' }]
  open()
  expect(screen.getByRole('alert').textContent).toContain('its dates here are from its usual schedule')
  screen.getByRole('link', { name: 'Coding contest' })
})

test('a saved competition that has closed isn’t promised back when Codeforces is down', () => {
  contests.feeds = [{ status: 'error', label: 'Codeforces' }]
  registered = [coding.id, 'closed-last-week']
  const { unmount } = open()
  expect(screen.queryByText('The rest show up once the listings load.')).toBeNull()
  unmount()
  registered = [coding.id, 'cf-4242']
  open()
  screen.getByText('The rest show up once the listings load.')
})

test('a role with nothing open says so and leads to every role', async () => {
  contests.all = [cases]
  open()
  screen.getByText('Nothing open for SDE right now')
  await userEvent.click(screen.getByRole('button', { name: 'Show all 1 for every role' }))
  screen.getByRole('link', { name: 'Case contest' })
})
