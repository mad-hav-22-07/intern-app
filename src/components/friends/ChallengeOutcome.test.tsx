import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Challenge } from '@shared/contracts/friends'
import { ChallengeOutcome } from './ChallengeOutcome'
import { unsentResult } from './unsentResult'

vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { rollNo: 'CS23B001' } }) }))

const mine = { score: 4, total: 5, durationSecs: 90 }
const challenge: Challenge = {
  id: 'c1',
  opponent: { id: 'b', name: 'Bala Iyer', rollNo: 'EE23B002', branch: '', targetRoles: [] },
  sentByMe: true,
  examId: 'e1',
  startsAt: new Date(Date.now() - 1000).toISOString(),
  closesAt: new Date(Date.now() + 86_400_000).toISOString(),
  status: 'accepted',
  mine: null,
  theirs: null,
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a score that fails to send is kept, and sending again finishes the challenge', async () => {
  const theirs = { score: 3, total: 5, durationSecs: 60 }
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(reply(200, { ...challenge, status: 'finished', mine, theirs }))
  vi.stubGlobal('fetch', fetch)
  render(<ChallengeOutcome challenge={challenge} result={mine} />)

  const again = await screen.findByRole('button', { name: 'Send again' })
  expect(unsentResult('CS23B001', 'c1')).toEqual(mine)
  expect(unsentResult('ME23B042', 'c1')).toBeNull()

  await userEvent.click(again)
  await screen.findByText('You won')
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual(mine)
  expect(unsentResult('CS23B001', 'c1')).toBeNull()
})

test('a closed challenge says so and offers no retry', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => reply(409, { error: { code: 'conflict', message: 'This challenge closed.' } })),
  )
  render(<ChallengeOutcome challenge={challenge} result={mine} />)
  await screen.findByText('This challenge closed.')
  expect(screen.queryByRole('button')).toBeNull()
  expect(unsentResult('CS23B001', 'c1')).toBeNull()
})
