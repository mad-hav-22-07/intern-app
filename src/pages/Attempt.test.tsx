import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import type { Attempt } from '@shared/contracts/attempts'
import AttemptPage from './Attempt'

vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { rollNo: 'ZZ24B101' } }) }))

const id = '6f1b0a52-53c6-4c43-9f0e-3a5f2a8f9b11'
const question = { text: 'How many?', options: ['One', 'Two', 'Three', 'Four'], answer: 1, explain: 'Count them.' }
const paper: Attempt = {
  id,
  kind: 'mcq',
  paperId: 'e4',
  title: 'Guesstimates',
  role: 'consult',
  minutes: 20,
  score: 0,
  total: 2,
  durationSecs: 90,
  finishedAt: '2026-12-24T10:00:00.000Z',
  opponent: 'Bala Iyer',
  saved: true,
  questions: [{ ...question, picked: 2 }, { ...question, picked: null }],
  problems: [],
}

function show(attempt: Attempt) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(attempt))))
  render(
    <MemoryRouter initialEntries={[`/attempts/${id}`]}>
      <Routes><Route path="/attempts/:id" element={<AttemptPage />} /></Routes>
    </MemoryRouter>,
  )
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a saved paper shows the pick, the right answer and what was left blank', async () => {
  show(paper)
  const [wrong, blank] = await screen.findAllByRole('listitem')
  expect(within(wrong).getByText('Two').parentElement!.textContent).toContain('Right answer')
  expect(within(wrong).getByText('Three').parentElement!.textContent).toContain('You picked this')
  within(wrong).getByText('Wrong')
  within(blank).getByText('Not attempted')
  expect(blank.textContent).not.toContain('You picked this')
})

test('questions drawn again never claim to know what was picked', async () => {
  show({ ...paper, saved: false, questions: [question, question] })
  await screen.findByText(/not what you picked/)
  for (const item of screen.getAllByRole('listitem')) {
    expect(within(item).getByText('Two').parentElement!.textContent).toContain('Right answer')
    expect(item.textContent).not.toMatch(/You picked this|Not attempted|Wrong/)
  }
  expect(screen.queryByText('Not attempted')).toBeNull()
})

test('a paper that changed shows the score and says why there are no questions', async () => {
  show({ ...paper, saved: false, questions: [] })
  await screen.findByText(/only the score of this paper/)
  expect(screen.queryByText('Question review')).toBeNull()
})

test('a round shows the submitted code', async () => {
  const code = 'def f():\n  return 1'
  const problems = [
    { problemId: 'cp-pair-sum', title: 'Pair Sum', submitted: { lang: 'python', code }, passed: 3, total: 9 },
    { problemId: 'gone', title: 'A removed one', submitted: null, passed: 0, total: 4 },
  ]
  show({ ...paper, kind: 'coding', score: 3, total: 13, questions: [], problems })
  expect((await screen.findByLabelText('Your code for Pair Sum')).textContent).toBe(code)
  screen.getByText('3 of 9 test cases passed · Python 3')
  screen.getByText(/^You never submitted this one/)
  expect(screen.getAllByRole('link', { name: /^Practise/ })).toHaveLength(1)
})
