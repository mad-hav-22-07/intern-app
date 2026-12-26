import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import type { Competition } from '@/data/competitions'
import { TRACK_MAP, trackItemIds } from '@/data/quant'
import Home from './Home'

const setProfile = vi.fn()
const app = {
  profile: { id: 'u1', targetRoles: [] as string[] },
  setProfile,
  done: [] as string[],
  solvedDaily: [],
  registered: [] as string[],
  streak: { todayCount: 0 },
  dailyGoal: 3,
}
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))
let contests: Competition[] = []
vi.mock('@/hooks/useContests', () => ({ useContests: () => ({ all: contests, loading: false, error: 'Can’t reach the server.', refresh }) }))
const refresh = vi.fn()
afterEach(() => {
  cleanup()
  app.profile.targetRoles = []
  app.done = []
  app.registered = []
  contests = []
})

test('choosing roles saves once, and says so when it fails', async () => {
  let fail = (_: Error) => {}
  setProfile.mockImplementation(() => new Promise((_, reject) => (fail = reject)))
  render(<Home />, { wrapper: MemoryRouter })
  await userEvent.click(screen.getByRole('checkbox', { name: /^SDE/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
  await userEvent.click(screen.getByRole('button', { name: 'Saving…' }))
  expect(setProfile.mock.calls).toEqual([[{ targetRoles: ['sde'] }]])

  fail(new Error('Can’t reach the server. Check your connection and try again.'))
  expect((await screen.findByRole('alert')).textContent).toContain('Can’t reach the server')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save and continue' }).disabled).toBe(false)
})

test('picks up the list ticked last at its next item, and suggests a section not started yet', async () => {
  app.profile.targetRoles = ['sde', 'quant']
  app.done = ['r-os', trackItemIds(TRACK_MAP.cses)[0]]
  render(<Home />, { wrapper: MemoryRouter })

  const left = (await screen.findByRole('heading', { name: 'Where you left off' })).closest('section')!
  expect(left.textContent).toContain('CSES Problem Set')
  expect(left.textContent).toContain(`Next: ${TRACK_MAP.cses.groups[0].items[1].title}`)
  const next = screen.getByRole('heading', { name: 'Start next' }).closest('section')!
  expect(next.textContent).toContain('Computer networking lectures')
  expect(next.textContent).not.toContain('NeetCode')
})

test('deadlines that failed to load can be tried again', async () => {
  app.profile.targetRoles = ['sde']
  render(<Home />, { wrapper: MemoryRouter })
  expect(screen.getByRole('alert').textContent).toBe('Can’t reach the server.')
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(refresh).toHaveBeenCalledTimes(1)
})

test('a saved contest of another role opens among those of every role', () => {
  const contest = (id: string, roles: Competition['roles']): Competition => ({
    id, title: `Round ${id}`, org: 'Org', source: 'Unstop', url: '', tag: 'Case Comp', roles, durationMins: null, prize: null, team: null, startsAt: new Date(Date.now() + 86_400_000).toISOString(), timeLabel: 'Starts',
  })
  app.profile.targetRoles = ['consult']
  app.registered = ['1']
  contests = [contest('1', ['sde']), contest('2', ['consult'])]
  render(<Home />, { wrapper: MemoryRouter })
  const address = (name: RegExp) => screen.getByRole('link', { name }).getAttribute('href')
  expect(address(/^Round 1/)).toBe('/competitions?q=Round%201&profile=all')
  expect(address(/^Round 2/)).toBe('/competitions?q=Round%202')
})
