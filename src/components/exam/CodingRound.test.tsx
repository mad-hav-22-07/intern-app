import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { MAX_CODE } from '@shared/contracts/attempts'
import type { Challenge } from '@shared/contracts/friends'
import { PROBLEM_MAP, type CodingRound as Round } from '@/data/coding'
import type { RunReport } from '@/lib/judge'
import AttemptPage from '@/pages/Attempt'
import { CodingRound } from './CodingRound'
import { keptRounds } from './endedRounds'

const app = {
  profile: { rollNo: 'ZZ24B101' },
  done: [] as string[],
  toggleDone: vi.fn(),
  logActivity: vi.fn(async () => true),
}
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({ offset: 0, refresh: async () => {} }) }))

const judge = vi.hoisted(() => vi.fn())
vi.mock('@/lib/judge', async (original) => ({ ...(await original<object>()), runCases: judge }))

const service = { down: false }
vi.mock('./useServiceDown', () => ({ useServiceDown: (needed: boolean) => needed && service.down }))

const problem = PROBLEM_MAP['cp-tp-mirror-message']
const total = problem.cases.length
const round: Round = {
  id: 'r1',
  title: 'One string problem',
  role: 'sde',
  minutes: 30,
  difficulty: 'Easy',
  problemIds: [problem.id],
  blockPaste: false,
}
const challenge: Challenge = {
  id: 'c1',
  opponent: { id: 'b', name: 'Bala Iyer', rollNo: 'ZZ24B102', branch: '', targetRoles: [] },
  sentByMe: true,
  examId: 'r1',
  startsInMins: 0,
  startsAt: '2026-12-24T10:00:00.000Z',
  closesAt: '2026-12-25T10:00:00.000Z',
  status: 'accepted',
  mine: null,
  theirs: null,
}

const report = (passed: number): RunReport => ({
  stdout: '',
  cases: problem.cases.map((c, i) => ({
    verdict: i < passed ? 'accepted' : 'wrong',
    args: c.args,
    output: '',
    expected: '',
    us: 10,
    hidden: false,
    compared: true,
  })),
})
const down: RunReport = { ...report(0), judgeDown: 'Judge returned 502.' }
/** A judge that takes this long to answer. */
const after = (ms: number, answer: RunReport) => () => new Promise((resolve) => setTimeout(() => resolve(answer), ms))

const fetch = vi.fn(async () => new Response(JSON.stringify({ challenge })))
const sent = () => JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const click = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await wait(0)
}

async function start(withChallenge?: Challenge) {
  const router = createMemoryRouter([
    { path: '/', element: <CodingRound round={round} challenge={withChallenge} /> },
    { path: '/practice', element: <p>Practice page</p> },
    { path: '/attempts/:id', element: <AttemptPage /> },
  ])
  render(<RouterProvider router={router} />)
  await click('Start')
  return router
}
async function endRound() {
  await click('End round')
  await click('End and see the report')
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetch)
  // Hashing a request takes real time, which the pretend clock doesn't cover.
  vi.spyOn(crypto.subtle, 'digest').mockResolvedValue(new ArrayBuffer(32))
  localStorage.clear()
  app.done = []
  service.down = false
  judge.mockResolvedValue(report(total))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

test('a problem solved in a round is saved as solved, once', async () => {
  await start()
  await click('Submit')
  expect(app.toggleDone.mock.calls).toEqual([[problem.id]])

  app.done = [problem.id]
  await wait(1000)
  await click('Submit')
  expect(app.toggleDone).toHaveBeenCalledTimes(1)
})

test('a problem that fails a case is not saved as solved', async () => {
  judge.mockResolvedValue(report(total - 1))
  await start()
  await click('Submit')
  expect(app.toggleDone).not.toHaveBeenCalled()
})

test('the clock keeps running while the laptop sleeps', async () => {
  await start()
  vi.setSystemTime(Date.now() + 20 * 60_000)
  await wait(1000)
  expect(screen.getByText('9:59')).toBeTruthy()
})

test('a submission sent before time runs out counts, even if the judge answers after', async () => {
  judge.mockImplementation(after(6000, report(total)))
  await start(challenge)
  await wait(30 * 60_000 - 3000)
  await click('Submit')
  await wait(4000)
  expect(screen.getByRole('status').textContent).toContain('last submission')
  expect(fetch).not.toHaveBeenCalled()

  await wait(3000)
  expect(screen.getByText('1 of 1')).toBeTruthy()
  expect(sent()).toMatchObject({
    id: challenge.id,
    inChallenge: true,
    durationSecs: 1800,
    problems: [{ problemId: problem.id, passed: total, total }],
  })
})

test('a round taken alone is saved with its code, and one that could not be sent goes the next time', async () => {
  fetch.mockRejectedValueOnce(new TypeError('offline'))
  await start()
  fireEvent.change(screen.getByLabelText(/^Code editor/), { target: { value: 'x'.repeat(MAX_CODE + 1) } })
  await click('Submit')
  await endRound()
  expect(screen.getByRole('button', { name: 'Send again' })).toBeTruthy()
  expect(keptRounds('ZZ24B101')).toHaveLength(1)

  cleanup()
  fetch.mockClear()
  await start()
  expect(sent()).toMatchObject({ inChallenge: false, problems: [{ submitted: { code: 'x'.repeat(MAX_CODE) }, passed: total }] })
  expect(keptRounds('ZZ24B101')).toEqual([])
})

test('ending the round waits for a submission the judge still has', async () => {
  judge.mockImplementation(after(6000, report(total)))
  await start()
  await click('Submit')
  await endRound()
  await wait(6000)
  expect(screen.getByText('Accepted')).toBeTruthy()
})

test('a submission the judge never answered can be judged again, and the score waits for it', async () => {
  judge.mockResolvedValue(down)
  await start(challenge)
  await click('Submit')
  await endRound()
  expect(screen.getByText('Not judged')).toBeTruthy()
  expect(screen.queryByText('Never submitted')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()

  judge.mockResolvedValue(report(total))
  await click('Judge it again')
  expect(screen.getByText('Accepted')).toBeTruthy()
  expect(app.toggleDone).toHaveBeenCalledWith(problem.id)
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('a submission the judge never answered no longer holds up the score once JavaScript is judged', async () => {
  judge.mockResolvedValue(down)
  await start(challenge)
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'python' } })
  await click('Submit')
  screen.getByText(/this round has no score until it is judged/)
  expect(screen.queryByText(/does not count against you/)).toBeNull()

  judge.mockResolvedValue(report(total))
  await click('Switch to JavaScript')
  await click('Submit')
  await endRound()
  expect(sent().problems).toMatchObject([{ submitted: { lang: 'javascript' }, passed: total }])
})

test('a round ended while the judge is down outlives the page, and goes to the friend once it is judged', async () => {
  judge.mockResolvedValue(down)
  await start(challenge)
  fireEvent.change(screen.getByLabelText(/^Code editor/), { target: { value: 'my code' } })
  await click('Submit')
  await endRound()
  // Nothing asks before leaving, because nothing is lost.
  cleanup()
  await wait(3 * 3600_000)

  const open = () => {
    const router = createMemoryRouter([{ path: '/attempts/:id', element: <AttemptPage /> }], { initialEntries: ['/attempts/c1'] })
    render(<RouterProvider router={router} />)
  }
  open()
  screen.getByText('Not judged')
  screen.getByText('my code')
  await click('Judge it again')
  screen.getByText(/^The judge still isn’t answering/)
  expect(fetch).not.toHaveBeenCalled()
  cleanup()

  open()
  judge.mockResolvedValue(report(total))
  const endedAt = keptRounds('ZZ24B101')[0].endedAt
  await click('Judge it again')
  screen.getByText('Accepted')
  expect(app.toggleDone).toHaveBeenCalledWith(problem.id)
  expect(sent()).toMatchObject({
    id: challenge.id,
    inChallenge: true,
    finishedAt: new Date(endedAt).toISOString(),
    problems: [{ submitted: { code: 'my code' }, passed: total }],
  })
  expect(keptRounds('ZZ24B101')).toEqual([])
})

test('leaving while the last submission is being judged keeps it, to be judged later', async () => {
  judge.mockImplementation(after(6000, report(total)))
  await start()
  await click('Submit')
  await endRound()
  cleanup()
  expect(Object.keys(keptRounds('ZZ24B101')[0].unjudged)).toEqual([problem.id])
})

test('another student on the same laptop doesn’t get the round', async () => {
  judge.mockResolvedValue(down)
  await start()
  await click('Submit')
  await endRound()
  expect(keptRounds('ZZ24B101')).toHaveLength(1)
  expect(keptRounds('ZZ24B102')).toEqual([])
})

test('a submission that passes nothing is not called partial', async () => {
  judge.mockResolvedValue(report(0))
  await start()
  await click('Submit')
  await endRound()
  expect(screen.getByText('Failed')).toBeTruthy()
})

test('the report keeps the code that was judged, not what was typed after', async () => {
  judge.mockImplementation(after(2000, report(1)))
  await start()
  const editor = screen.getByLabelText(/^Code editor/)
  fireEvent.change(editor, { target: { value: 'first' } })
  await click('Submit')
  fireEvent.change(editor, { target: { value: 'second' } })
  await wait(2000)
  await endRound()
  expect(screen.getByText('first')).toBeTruthy()
})

test('on a phone it says that a laptop is better, runs without fullscreen, and counts going to another app', async () => {
  vi.mocked(window.matchMedia).mockImplementation((media) => Object.assign(new EventTarget(), { media, matches: false }) as MediaQueryList)
  const seen = vi.spyOn(document, 'visibilityState', 'get')
  vi.stubGlobal('scrollTo', () => {})
  const router = createMemoryRouter([{ path: '/', element: <CodingRound round={round} /> }])
  render(<RouterProvider router={router} />)
  screen.getByText('A laptop is better for this round.')
  screen.getByText(/^This browser can’t show a page in fullscreen/)
  screen.getByText(/each time you switch to another tab or app or lock the screen/)
  await click('Start')
  for (const state of ['hidden', 'visible'] as const) {
    seen.mockReturnValue(state)
    fireEvent(document, new Event('visibilitychange'))
  }
  screen.getByText('1 in your report')
  await endRound()
  expect(screen.getByText('Tab or app switches').nextSibling?.textContent).toBe('1')
  vi.mocked(window.matchMedia).mockImplementation((media) => Object.assign(new EventTarget(), { media, matches: true }) as MediaQueryList)
})

test('before the clock starts, a student hears that only JavaScript runs, and what that means for the friend', async () => {
  service.down = true
  const router = createMemoryRouter([{ path: '/', element: <CodingRound round={round} challenge={challenge} /> }])
  render(<RouterProvider router={router} />)
  expect(screen.getByRole('status').textContent).toMatch(/^Only Python 3, JavaScript and TypeScript run right now.*Bala Iyer/)
  await click('Start')
  expect(screen.getByLabelText<HTMLSelectElement>('Language').value).toBe('javascript')
  expect(screen.queryByRole('status')).toBeNull()
})

test('a round opens in the language picked in practice, with fresh code', async () => {
  localStorage.setItem('ipd.lang.ZZ24B101', 'cpp')
  localStorage.setItem(`ipd.draft.ZZ24B101.${problem.id}:cpp`, 'solved this last week')
  await start()
  expect(screen.getByLabelText<HTMLSelectElement>('Language').value).toBe('cpp')
  expect(screen.getByLabelText<HTMLTextAreaElement>(/^Code editor/).value).toMatch(/your code here/)
})

test('leaving mid-round asks first', async () => {
  const router = await start()
  await act(() => router.navigate('/practice'))
  expect(screen.queryByText('Practice page')).toBeNull()
  await click('Stay')
  expect(screen.getByText('30:00')).toBeTruthy()

  await act(() => router.navigate('/practice'))
  await click('Leave')
  expect(screen.getByText('Practice page')).toBeTruthy()
})
