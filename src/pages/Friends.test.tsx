import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import Friends from './Friends'

let friendRequests = 0
vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { id: 'u1', rollNo: 'CS23B001' } }) }))
vi.mock('@/context/ChallengesContext', () => ({
  useChallenges: () => ({ challenges: [], error: null, waiting: 0, friendRequests, refresh: async () => {} }),
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a friend request that arrives while the page is open appears on it, with one more question to the server', async () => {
  const overview = { friends: [], incoming: [] as object[], outgoing: [] }
  const fetch = vi.fn(async (url: string) => Response.json(url === '/api/friends' ? overview : []))
  vi.stubGlobal('fetch', fetch)
  const { rerender } = render(<Friends />, { wrapper: MemoryRouter })
  await screen.findByRole('heading', { name: 'Add a friend' })
  expect(screen.queryByRole('heading', { name: 'Requests for you' })).toBeNull()

  overview.incoming = [{ id: 'r1', person: { id: 'b', name: 'Bala Iyer', rollNo: 'EE23B002', branch: '', targetRoles: [] } }]
  friendRequests = 1
  rerender(<Friends />)
  await screen.findByRole('heading', { name: 'Requests for you' })
  expect(fetch.mock.calls.filter(([url]) => url === '/api/friends')).toHaveLength(2)
})
