import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import type { FriendProfile as Data } from '@shared/contracts/friends'
import FriendProfile from './FriendProfile'

const ME = '0b44a36a-2c94-4b0c-8804-2e07b3084dd0'
const BALA = '0b44a36a-2c94-4b0c-8804-2e07b3084dd1'
vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { id: ME }, dailyGoal: 3 }) }))

const bala: Data = {
  id: BALA,
  name: 'Bala Iyer',
  rollNo: 'EE23B002',
  branch: 'Physics',
  targetRoles: ['quant'],
  streak: 5,
  bestStreak: 12,
  weekCount: 9,
  solved: 14,
  activity: {},
  challenges: [],
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const refusal = (status: number, message: string) => reply(status, { error: { code: 'x', message } })

function open(fetch: typeof window.fetch, id = BALA) {
  vi.stubGlobal('fetch', fetch)
  render(
    <MemoryRouter initialEntries={[`/friends/${id}`]}>
      <Routes>
        <Route path="/friends" element={<p>The friends list</p>} />
        <Route path="/friends/:userId" element={<FriendProfile />} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a failed load can be tried again', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(refusal(500, 'Something broke on our side. Try again.'))
    .mockResolvedValueOnce(reply(200, bala))
  open(fetch)
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByRole('heading', { name: 'Bala Iyer' })
  expect(screen.getByRole('button', { name: 'Challenge' })).toBeTruthy()
})

test('being removed while the page is open takes the numbers away', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(reply(200, bala)).mockResolvedValueOnce(refusal(404, 'Friend not found.'))
  open(fetch)
  await screen.findByText('Bala Iyer')
  window.dispatchEvent(new Event('focus'))
  await screen.findByText('You’re not friends with this student')
  expect(screen.queryByText('Bala Iyer')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Challenge' })).toBeNull()
})

test('removing a friend asks first, then goes back to the list', async () => {
  const fetch = vi.fn(async (_: unknown, init?: RequestInit) => reply(200, init?.method === 'DELETE' ? null : bala))
  const removals = () => fetch.mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url)
  open(fetch)
  await userEvent.click(await screen.findByRole('button', { name: 'Remove friend' }))
  expect(removals()).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
  await screen.findByText('The friends list')
  expect(removals()).toEqual([`/api/friends/${BALA}`])
})

// `/api/friends/leaderboard` answers with a list, which this page can't show.
test.each(['leaderboard', 'nope'])('an address that is not an id asks the server nothing: %s', async (id) => {
  const fetch = vi.fn()
  open(fetch, id)
  await screen.findByText('You’re not friends with this student')
  expect(fetch).not.toHaveBeenCalled()
})

test('a friend who has done nothing yet gets no empty grid', async () => {
  open(vi.fn(async () => reply(200, { ...bala, streak: 0, bestStreak: 0, weekCount: 0, solved: 0 })))
  await screen.findByText(/Nothing logged yet/)
  screen.getByText('No finished challenges yet')
})

test('you can’t challenge yourself from your own page', async () => {
  open(vi.fn(async () => reply(200, { ...bala, id: ME })), ME)
  await screen.findByText(/what your friends see/)
  expect(screen.queryByRole('button', { name: 'Challenge' })).toBeNull()
  expect(screen.queryByText('No finished challenges yet')).toBeNull()
})
