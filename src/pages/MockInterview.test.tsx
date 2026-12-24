import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { PROJECT_QUESTIONS } from '@/data/projectQuestions'
import MockInterview from './MockInterview'

const app = { profile: { targetRoles: ['aiml'] }, logActivity: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

const ALL = Object.values(PROJECT_QUESTIONS).flat()

afterEach(() => {
  cleanup()
  app.logActivity.mockClear()
})

const open = () =>
  render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <MockInterview /> }])} />)
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const heading = () => screen.getByRole('heading', { level: 1 }).textContent!
const asked = () => ALL.find((x) => x.q === heading())!
const answer = async (text: string) => {
  await userEvent.type(screen.getByRole('textbox'), text)
  await press(/^(Next question|Finish round)$/)
}

/** Answers the whole round and returns the questions it asked. */
async function finishRound() {
  const seen = []
  for (let n = 1; n <= 5; n++) {
    const question = asked()
    seen.push(question)
    await answer(`Answer ${n}`)
    expect(heading()).toBe(question.followUp)
    await answer(`Follow-up ${n}`)
  }
  return seen
}

test('asks each follow-up after its question, then shows what a good answer contains beside each answer', async () => {
  open()
  await press('Start Your projects')
  const seen = await finishRound()

  expect(heading()).toBe('Round finished')
  expect(screen.getByText(/Nobody marks this\./)).toBeTruthy()
  for (const [i, { q, followUp, listeningFor }] of seen.entries()) {
    const block = within(screen.getByText(q).closest<HTMLElement>('.grid')!)
    for (const text of [`Answer ${i + 1}`, followUp, `Follow-up ${i + 1}`, listeningFor]) block.getByText(text)
  }
  expect(app.logActivity.mock.calls).toEqual([['mock-interview']])

  await press('Choose another round')
  await press('Start Your projects')
  const again = await finishRound()
  expect(again.filter((q) => seen.includes(q))).toEqual([])
})

test('shows what a good answer contains only when asked, and hides it again for the next question', async () => {
  open()
  await press('Start Your projects')
  const { listeningFor } = asked()
  expect(screen.queryByText(listeningFor)).toBeNull()
  await press('Show what to cover')
  screen.getByText(listeningFor)
  await answer('Mine')
  expect(screen.queryByText(listeningFor)).toBeNull()
  // The follow-up has no notes of its own.
  expect(screen.queryByRole('button', { name: /what to cover/ })).toBeNull()
})

test('a question that doesn’t fit can be swapped, but not once something is written', async () => {
  open()
  await press('Start Your projects')
  const before = heading()
  await press('Ask something else')
  expect(heading()).not.toBe(before)
  await userEvent.type(screen.getByRole('textbox'), 'Half an answer')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Ask something else' }).disabled).toBe(true)
})

test('leaving with something written asks first', async () => {
  open()
  await press('Start Your projects')
  await answer('Half an answer')
  await press('Leave Your projects')
  within(screen.getByRole('dialog')).getByText('Your answers will be lost.')
  await press('Stay')
  screen.getByText('Half an answer')
})

test('the other rounds ask the same questions, with nothing to compare against', async () => {
  open()
  await press('Start Model choice and serving')
  expect(heading()).toMatch(/^Pick the project you are proudest of/)
  expect(screen.queryByRole('button', { name: 'Ask something else' })).toBeNull()
  for (const text of ['One', 'Two', 'Three']) await answer(text)
  expect(heading()).toBe('Round finished')
  expect(screen.queryByText('What a good answer contains')).toBeNull()
})

test('the questions can be read by group without starting a round', async () => {
  open()
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').length - 1
  expect(rows()).toBe(PROJECT_QUESTIONS.any.length)
  await userEvent.click(screen.getByRole('tab', { name: /^Research/ }))
  expect(rows()).toBe(PROJECT_QUESTIONS.research.length)
  screen.getByText(PROJECT_QUESTIONS.research[0].listeningFor)
})
