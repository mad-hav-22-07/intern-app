import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { CaseFeedback } from '@shared/contracts/feedback'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DAILY } from '@/data/daily'
import { dailyFor } from '@/lib/daily'
import Daily from './Daily'

const app = { profile: { id: 'u1', rollNo: 'ZZ24B101', targetRoles: ['fmcg'] }, solvedDaily: [] as string[], markDailySolved: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime('2026-12-24T23:50:00+05:30')
  localStorage.clear()
  app.profile.targetRoles = ['fmcg']
  app.solvedDaily = []
  app.markDailySolved.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const page = (
  <MemoryRouter>
    <Daily />
  </MemoryRouter>
)
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const options = () => screen.getAllByRole('button').filter((b) => /^[A-D]/.test(b.textContent!))
/** Picks the first option of every question. */
const answerAll = () => {
  while (options().some((o) => !(o as HTMLButtonElement).disabled)) {
    fireEvent.click(options().find((o) => !(o as HTMLButtonElement).disabled)!)
  }
}

test('a page left open past midnight does not mark the new challenge as done', async () => {
  render(page)
  answerAll()
  expect(app.markDailySolved).toHaveBeenCalledTimes(1)

  app.solvedDaily = [app.markDailySolved.mock.calls[0][0]]
  await wait(11 * 60_000)
  expect(screen.getByRole('heading', { name: dailyFor('fmcg')!.title })).toBeTruthy()
  expect(app.markDailySolved).toHaveBeenCalledTimes(1)
  expect(options().every((o) => !(o as HTMLButtonElement).disabled)).toBe(true)
})

test('shows the question of the current role, with no second way to choose one', () => {
  app.profile.targetRoles = ['fmcg', 'core']
  localStorage.setItem('ipd.role.v1:u1', 'core')
  render(page)
  screen.getByRole('heading', { name: dailyFor('core')!.title })
  expect(screen.queryByRole('button', { name: /^FMCG/ })).toBeNull()
})

test('a set that did not save can be saved again', async () => {
  render(page)
  answerAll()
  expect(screen.queryByRole('button', { name: 'Save again' })).toBeNull()

  await wait(3000)
  fireEvent.click(screen.getByRole('button', { name: 'Save again' }))
  expect(app.markDailySolved.mock.calls[1]).toEqual(app.markDailySolved.mock.calls[0])
})

test('an answer written in words is there again after a reload', () => {
  app.profile.targetRoles = ['consult']
  const { unmount } = render(page)
  fireEvent.change(screen.getByRole('textbox', { name: 'Your answer' }), { target: { value: 'Start from households' } })
  unmount()
  render(page)
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('Start from households')
})

test('an answer that is being written at midnight stays, with its question, until they open the new one', async () => {
  app.profile.targetRoles = ['consult']
  render(page)
  const { title } = dailyFor('consult')!
  const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Your answer' })
  fireEvent.change(box(), { target: { value: 'Start from households' } })
  await wait(11 * 60_000)
  screen.getByRole('heading', { name: title })
  expect(box().value).toBe('Start from households')

  fireEvent.click(screen.getByRole('button', { name: 'Open today’s question' }))
  screen.getByRole('heading', { name: dailyFor('consult')!.title })
  expect(box().value).toBe('')
  expect(screen.queryByRole('button', { name: 'Open today’s question' })).toBeNull()
})

describe.each(['guesstimate', 'case'])('a %s', (kind) => {
  const ANSWER = 'Screens: 200 seats x 4 shows x 30% = 240 tickets a day.'
  const FEEDBACK: CaseFeedback = {
    standing: 'You stop at the tickets.',
    parts: [{ id: 'answer', label: 'Final answer', state: 'needs work' }],
    problems: [{ part: 'answer', quote: '240 tickets a day', wrong: 'This is not revenue.', why: 'It was asked for.', fix: 'Multiply by a price.', sum: null }],
    works: [],
    next: 'Read the question again before you stop.',
  }
  let sent: unknown[]
  let answerTo: () => Response

  beforeEach(() => {
    app.profile.targetRoles = ['consult']
    // Only the date, because a request takes real time.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() })
    while (dailyFor('consult')!.kind !== kind) vi.setSystemTime(Date.now() + 86_400_000)
    sent = []
    answerTo = () => Response.json({ feedback: FEEDBACK, checksLeftToday: 9 })
    vi.stubGlobal('fetch', async (_url: string, { method, body }: RequestInit) => {
      if (method === 'GET') return Response.json({ on: true, checksLeftToday: 10 })
      sent.push(JSON.parse(String(body)))
      return answerTo()
    })
  })
  const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Your answer' })
  const checkIt = async () => {
    render(page)
    fireEvent.change(box(), { target: { value: ANSWER } })
    fireEvent.click(await screen.findByRole('button', { name: 'Check my answer' }))
  }

  test('is checked, and shows each problem with its fix. Six days later the same question starts empty', async () => {
    await checkIt()
    await screen.findByText('Multiply by a price.')
    expect(sent).toEqual([{ caseId: dailyFor('consult')!.id, answer: ANSWER, solutionOpened: false }])
    screen.getByText('This is not revenue.')
    cleanup()

    vi.setSystemTime(Date.now() + DAILY.consult.length * 86_400_000)
    render(page)
    await screen.findByRole('button', { name: 'Check my answer' })
    expect(box().value).toBe('')
    expect(screen.queryByText('This is not revenue.')).toBeNull()
  })

  test('keeps the answer when the check fails, and says why', async () => {
    answerTo = () => Response.json({ error: { code: 'feedback_spent', message: 'The credits are used up.' } }, { status: 503 })
    await checkIt()
    await screen.findByText('The credits are used up.')
    expect(box().value).toBe(ANSWER)
    screen.getByRole('button', { name: 'Show a strong answer' })
  })
})
