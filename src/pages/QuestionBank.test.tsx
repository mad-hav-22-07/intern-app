import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { QUESTION_BANK } from '@/data/questionBank'
import QuestionBank from './QuestionBank'

const app = { profile: { targetRoles: ['quant'] as string[] }, done: [] as string[], toggleDone: vi.fn(), setManyDone: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

function Address() {
  return <output>{useLocation().search}</output>
}
const open = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/questions${search}`]}>
      <QuestionBank />
      <Address />
    </MemoryRouter>,
  )
const rowCount = () => within(screen.getByRole('table')).getAllByRole('row').length - 1

afterEach(() => {
  cleanup()
  app.profile.targetRoles = ['quant']
  app.done = []
  app.setManyDone.mockClear()
})

test('starts on the student’s own roles and narrows to a difficulty', async () => {
  open()
  const quant = QUESTION_BANK.filter((q) => q.roles.includes('quant'))
  expect(rowCount()).toBe(quant.length)
  await userEvent.selectOptions(screen.getByLabelText('Difficulty'), 'Medium')
  expect(rowCount()).toBe(quant.filter((q) => q.difficulty === 'Medium').length)
  expect(screen.getByRole('status').textContent).toBe('?difficulty=Medium')
})

test('shows everything to a student with no roles yet', () => {
  app.profile.targetRoles = []
  open()
  expect(rowCount()).toBe(QUESTION_BANK.length)
})

test('opens with the filters in the link', () => {
  open('?role=consult&topic=Guesstimates')
  expect(rowCount()).toBe(QUESTION_BANK.filter((q) => q.topics.includes('Guesstimates')).length)
})

test('unticks a question, and hides finished ones under “Not done yet”', async () => {
  app.done = ['bs-101']
  open('?q=passenger')
  await userEvent.click(screen.getByLabelText('Done: Drunk Passenger'))
  expect(app.setManyDone).toHaveBeenCalledWith(['bs-101'], false)
  await userEvent.click(screen.getByLabelText('Not done yet'))
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByText('You’ve done all of these')).toBeTruthy()
})
