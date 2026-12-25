import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Challenge } from '@shared/contracts/friends'
import { ChallengeLobby } from './ChallengeLobby'

const challenges = vi.hoisted(() => ({
  now: 0,
  offset: 0,
  challenges: undefined as Challenge[] | undefined,
  error: null as string | null,
  answer: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { rollNo: 'ZZ24B101' } }) }))
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => challenges, useNow: () => challenges.now }))

const start = Date.parse('2026-12-26T15:30:00.000Z')
const challenge = (part: Partial<Challenge>): Challenge => ({
  id: 'c1',
  opponent: { id: 'b', name: 'Bala Iyer', rollNo: 'ZZ24B102', branch: '', targetRoles: [] },
  sentByMe: true,
  examId: 'e4',
  startsInMins: 5,
  startsAt: null,
  closesAt: new Date(start + 86_400_000).toISOString(),
  status: 'pending',
  mine: null,
  theirs: null,
  ...part,
})
const accepted = { status: 'accepted', startsAt: new Date(start).toISOString() } as const

beforeEach(() => {
  localStorage.clear()
  challenges.answer.mockReset()
  vi.stubGlobal('fetch', vi.fn(async (path: string) =>
    new Response(JSON.stringify(
      path === '/api/exams'
        ? [{ id: 'e4', title: 'Guesstimates', role: 'consult', minutes: 20, questionCount: 8, difficulty: 'Medium' }]
        : [challenge(accepted)],
    ))))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const onStart = vi.fn()
const page = () => <ChallengeLobby id="c1" onStart={onStart} />
function show(secondsLeft: number, part?: Partial<Challenge>) {
  Object.assign(challenges, { now: start - secondsLeft * 1000, error: null, challenges: part && [challenge(part)] })
  return render(page(), { wrapper: MemoryRouter })
}

test('the page goes from waiting, through the countdown, to the start button by itself', async () => {
  const { rerender } = show(400, {})
  await screen.findByText('Starts 5 min after Bala Iyer accepts', { selector: ':not([role])' })
  screen.getByText('Not answered yet')

  challenges.challenges = [challenge(accepted)]
  challenges.now = start - 272_000
  rerender(page())
  expect(screen.getByRole('timer').textContent).toBe('4:32')
  expect(screen.queryByRole('button')).toBeNull()

  challenges.now = start
  rerender(page())
  expect(screen.queryByRole('timer')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('You can start now')
  await userEvent.click(screen.getByRole('button', { name: 'Start' }))
  expect(onStart).toHaveBeenCalledOnce()
})

test('no countdown and no button until the server’s clock is known', async () => {
  show(-60)
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  screen.getByLabelText('Loading')
  expect(screen.queryByRole('button')).toBeNull()
})

test('if the first news of challenges fails, it says so and can be tried again', async () => {
  const { rerender } = show(400)
  challenges.error = 'Can’t reach the server.'
  rerender(page())
  expect((await screen.findByRole('alert')).textContent).toContain('Can’t reach the server.')
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(challenges.refresh).toHaveBeenCalledOnce()
})

test('after a friend declines, the sender can go and pick someone else', async () => {
  show(400, { status: 'declined' })
  expect((await screen.findByRole('link', { name: 'Challenge someone else' })).getAttribute('href')).toBe('/friends')
  cleanup()
  show(400, { status: 'declined', sentByMe: false })
  await screen.findByText('You declined', { selector: ':not([role])' })
  expect(screen.queryByRole('link', { name: 'Challenge someone else' })).toBeNull()
})

test('a friend can answer here, and is told if it didn’t work', async () => {
  challenges.answer.mockRejectedValue(new Error('This challenge has run out.'))
  show(400, { sentByMe: false })
  await userEvent.click(await screen.findByRole('button', { name: 'Accept' }))
  expect(challenges.answer).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }), 'accept')
  expect((await screen.findByRole('alert')).textContent).toBe('This challenge has run out.')
})

test('an older challenge with a fixed time days away shows its day and time', async () => {
  show(3 * 86_400, { ...accepted, startsInMins: null })
  await screen.findByText(/^Starts Sat, 26 Dec, /, { selector: ':not([role])' })
  expect(screen.queryByRole('timer')).toBeNull()
})

test('both scores are here once both have finished, with the way to the answers', async () => {
  const score = (n: number) => ({ score: n, total: 8, durationSecs: 60 })
  show(-60, { ...accepted, status: 'finished', mine: score(6), theirs: score(4) })
  await screen.findByText('You won', { selector: ':not([role])' })
  screen.getByText('6/8 questions in 1m 0s')
  screen.getByText('4/8 questions in 1m 0s')
  expect(screen.getByRole('link', { name: 'Review your answers' }).getAttribute('href')).toBe('/attempts/c1')
})

test('a coding score that the release before left in this browser is sent, and forgotten once it is in', async () => {
  const mine = { score: 4, total: 5, durationSecs: 90 }
  const key = 'ipd.unsent.ZZ24B101.c1'
  localStorage.setItem(key, JSON.stringify(mine))
  let isUp = false
  const sent = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method !== 'POST') return new Response(JSON.stringify(path === '/api/exams' ? [] : [challenge(accepted)]))
    if (!isUp) throw new TypeError('offline')
    sent(path, JSON.parse(init.body as string))
    return new Response(JSON.stringify(challenge({ ...accepted, examId: 'cr2', mine })))
  }))
  show(-60, { ...accepted, examId: 'cr2' })
  const again = await screen.findByRole('button', { name: 'Send again' })
  expect(localStorage.getItem(key)).not.toBeNull()

  isUp = true
  await userEvent.click(again)
  await screen.findByText('You: 4/5 test cases in 1m 30s')
  expect(sent).toHaveBeenCalledWith('/api/friends/challenges/c1/result', mine)
  await waitFor(() => expect(localStorage.getItem(key)).toBeNull())
})
