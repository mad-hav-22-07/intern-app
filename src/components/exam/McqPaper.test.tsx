import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ExamPaper } from '@shared/contracts/exams'
import { McqPaper } from './McqPaper'

const app = vi.hoisted(() => ({ profile: { rollNo: 'CS23B001' }, logActivity: vi.fn() }))
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({ offset: 0, refresh: async () => {} }) }))

const paper: ExamPaper = {
  id: 'e1',
  title: 'SDE Screening Simulation',
  role: 'sde',
  minutes: 30,
  questionCount: 2,
  difficulty: 'Medium',
}
const questions = [
  { text: 'What does this print?', code: 'print(2 ** 3)', options: ['6', '8', '9', '5'] },
  { text: 'Which is a stack?', options: ['LIFO', 'FIFO', 'A tree', 'A heap'] },
]
const started = { seed: 's1', version: 'v1', questions }
const marked = {
  score: 1,
  total: 2,
  durationSecs: 5,
  challenge: null,
  review: [
    { ...questions[0], picked: 1, answer: 1, explain: 'Two cubed is eight.' },
    { ...questions[1], picked: null, answer: 0, explain: 'Last in, first out.' },
  ],
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const fetch = vi.fn()
const sent = (call: number) => [fetch.mock.calls[call][0], JSON.parse(fetch.mock.calls[call][1].body)]

beforeEach(() => {
  localStorage.clear()
  app.logActivity.mockClear()
  fetch.mockReset()
  vi.stubGlobal('fetch', fetch)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open() {
  const router = createMemoryRouter([
    { path: '/', element: <McqPaper paper={paper} /> },
    { path: '/practice', element: <p>Practice page</p> },
  ])
  return { ...render(<RouterProvider router={router} />), router }
}

const begin = () => userEvent.click(screen.getByRole('button', { name: 'Start' }))

async function answerAndSubmit() {
  await userEvent.click(await screen.findByRole('button', { name: /8$/ }))
  await userEvent.click(screen.getAllByRole('button', { name: 'Submit paper' })[0])
  await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
}

test('answers survive a lost connection and a reload, then get marked', async () => {
  fetch.mockResolvedValueOnce(reply(200, started)).mockRejectedValue(new TypeError('offline'))
  const first = open()
  await begin()
  await answerAndSubmit()
  await screen.findByRole('button', { name: 'Send again' })
  expect(app.logActivity).not.toHaveBeenCalled()
  first.unmount()

  open()
  const again = await screen.findByRole('button', { name: 'Send again' })
  fetch.mockResolvedValue(reply(200, marked))
  await userEvent.click(again)

  await screen.findByText('Two cubed is eight.')
  expect(sent(3)).toEqual(sent(1))
  expect(sent(3)).toMatchObject(['/api/exams/e1/submit', { seed: 's1', version: 'v1', answers: [1, null] }])
  expect(localStorage).toHaveLength(0)
  expect(app.logActivity.mock.calls).toEqual([['mock-exam']])
})

test('a paper that can no longer be marked says why and is not kept', async () => {
  const message = 'This paper’s questions changed while you were taking it.'
  fetch
    .mockResolvedValueOnce(reply(200, started))
    .mockResolvedValueOnce(reply(409, { error: { code: 'conflict', message } }))
  open()
  await begin()
  await answerAndSubmit()
  await screen.findByText(message)
  expect(screen.queryByRole('button', { name: 'Send again' })).toBeNull()
  expect(localStorage).toHaveLength(0)
})

test('a paper that fails to load can be tried again', async () => {
  fetch.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(reply(200, started))
  open()
  await begin()
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByText('print(2 ** 3)')
})

test('leaving part-way asks first, and leaving after submitting does not', async () => {
  fetch.mockResolvedValueOnce(reply(200, started)).mockResolvedValue(reply(200, marked))
  const { router } = open()
  await begin()
  await userEvent.click(await screen.findByRole('button', { name: /8$/ }))
  await act(() => router.navigate('/practice'))
  await userEvent.click(screen.getByRole('button', { name: 'Stay' }))
  expect(screen.getByRole('button', { name: /8$/ }).getAttribute('aria-pressed')).toBe('true')

  await answerAndSubmit()
  await screen.findByText('Two cubed is eight.')
  await act(() => router.navigate('/practice'))
  await screen.findByText('Practice page')
})

test('nothing is drawn and no clock runs until Start is pressed', async () => {
  open()
  screen.getByText('2 questions in 30 minutes. You get new ones each time.')
  expect(screen.queryByRole('timer')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})

test('the result says where to find the review again, for the role the paper belongs to', async () => {
  fetch.mockResolvedValueOnce(reply(200, started)).mockResolvedValue(reply(200, marked))
  open()
  await begin()
  await answerAndSubmit()
  const link = await screen.findByRole('link', { name: 'My attempts' })
  expect(link.getAttribute('href')).toBe('/attempts?role=sde')
})

test('the review can be narrowed to what was missed', async () => {
  fetch.mockResolvedValueOnce(reply(200, started)).mockResolvedValue(reply(200, marked))
  open()
  await begin()
  await answerAndSubmit()
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Only the 1 I missed' }))
  expect(screen.queryByText('Two cubed is eight.')).toBeNull()
  screen.getByText('Last in, first out.')
})
