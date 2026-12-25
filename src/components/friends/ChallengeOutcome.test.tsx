import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { RoundSubmission } from '@shared/contracts/attempts'
import type { Challenge } from '@shared/contracts/friends'
import { keepRound, keptRound, type EndedRound } from '@/components/exam/endedRounds'
import { RoundOutcome } from './ChallengeOutcome'

vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { rollNo: 'CS23B001' } }) }))
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({ offset: 0, refresh: async () => {} }) }))

const mine = { score: 4, total: 5, durationSecs: 90 }
const round: RoundSubmission = {
  id: 'c1',
  inChallenge: true,
  paperId: 'cr2',
  title: 'One array problem',
  role: 'sde',
  minutes: 20,
  durationSecs: 90,
  problems: [{ problemId: 'p1', title: 'Pair Sum', submitted: { lang: 'python', code: 'pass' }, passed: 4, total: 5 }],
}
const challenge: Challenge = {
  id: 'c1',
  opponent: { id: 'b', name: 'Bala Iyer', rollNo: 'EE23B002', branch: '', targetRoles: [] },
  sentByMe: true,
  examId: 'cr2',
  startsInMins: 0,
  startsAt: new Date(Date.now() - 1000).toISOString(),
  closesAt: new Date(Date.now() + 86_400_000).toISOString(),
  status: 'accepted',
  mine: null,
  theirs: null,
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  localStorage.clear()
  keepRound('CS23B001', { id: 'c1' } as EndedRound)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a score that fails to send is kept, and sending again finishes the challenge', async () => {
  const theirs = { score: 3, total: 5, durationSecs: 60 }
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(reply(200, { challenge: { ...challenge, status: 'finished', mine, theirs } }))
  vi.stubGlobal('fetch', fetch)
  render(<RoundOutcome challenge={challenge} round={round} />, { wrapper: MemoryRouter })

  const again = await screen.findByRole('button', { name: 'Send again' })
  expect(keptRound('CS23B001', 'c1')).not.toBeNull()
  expect(keptRound('ME23B000', 'c1')).toBeNull()

  await userEvent.click(again)
  await screen.findByText('You won')
  expect(screen.getByRole('link', { name: 'My attempts' }).getAttribute('href')).toBe('/attempts?role=sde')
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual(round)
  expect(keptRound('CS23B001', 'c1')).toBeNull()
})

test('a closed challenge says so, and the code can still be saved without it', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => reply(409, { error: { code: 'conflict', message: 'This challenge closed.' } })),
  )
  const saveAlone = vi.fn()
  render(<RoundOutcome challenge={challenge} round={round} onSaveAlone={saveAlone} />, { wrapper: MemoryRouter })
  await screen.findByText('This challenge closed.')
  expect(screen.queryByRole('button', { name: 'Send again' })).toBeNull()
  expect(keptRound('CS23B001', 'c1')).not.toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Save it without the challenge' }))
  expect(saveAlone).toHaveBeenCalledOnce()
})
