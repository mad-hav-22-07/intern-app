import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { QUESTION_BANK } from '@/data/questionBank'
import QuestionBank from './QuestionBank'

const app = {
  profile: { id: 'u1', targetRoles: ['quant'] as string[] },
  done: [] as string[],
  toggleDone: vi.fn(),
  setManyDone: vi.fn(),
}
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))
vi.stubGlobal('scrollTo', vi.fn())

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
const rows = () => screen.queryAllByRole('checkbox', { name: /^Done: / })
const total = () => Number(/of (\d+) done/.exec(screen.getAllByText(/of \d+ done$/)[0].textContent!)![1])
const topic = (name: RegExp) => within(screen.getByRole('navigation', { name: 'Topics' })).getByRole('link', { name })
const quant = QUESTION_BANK.filter((q) => q.roles.includes('quant'))

afterEach(() => {
  cleanup()
  localStorage.clear()
  app.profile.targetRoles = ['quant']
  app.done = []
  app.toggleDone.mockClear()
  app.setManyDone.mockClear()
})

test('opens the first topic of the current role, and moves to another', async () => {
  open()
  expect(total()).toBe(quant.length)
  expect(rows()).toHaveLength(quant.filter((q) => q.roles[0] === 'quant' && q.topics[0] === 'Probability').length)

  await userEvent.click(topic(/^Markets/))
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Markets')
  expect(rows()).toHaveLength(quant.filter((q) => q.roles[0] === 'quant' && q.topics[0] === 'Markets').length)
})

test('what is mainly for another role is listed under that role, not in quant’s topics', async () => {
  open()
  await userEvent.click(topic(/^SDE/))
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Borrowed from SDE')
  expect(rows()).toHaveLength(quant.filter((q) => q.roles[0] === 'sde').length)
})

test('asks a student with no roles to choose one', () => {
  app.profile.targetRoles = []
  open()
  expect(screen.getByRole('link', { name: 'Choose roles' })).toBeTruthy()
})

test('opens the role, topic and difficulty in the link', () => {
  open('?role=consult&topic=Guesstimates&difficulty=Easy')
  screen.getByText(/^Questions for Consulting/)
  expect(rows()).toHaveLength(
    QUESTION_BANK.filter((q) => q.roles[0] === 'consult' && q.topics[0] === 'Guesstimates' && q.difficulty === 'Easy').length,
  )
})

test('ticks a question once', async () => {
  open('?q=drunk+passenger')
  await userEvent.click(screen.getByLabelText('Done: Drunk Passenger'))
  expect(app.toggleDone.mock.calls).toEqual([['bs-101']])
})

test('unticks a question, and hides finished ones under “Not done yet”', async () => {
  app.done = ['bs-101']
  open('?q=drunk+passenger')
  await userEvent.click(screen.getByLabelText('Done: Drunk Passenger'))
  expect(app.setManyDone).toHaveBeenCalledWith(['bs-101'], false)
  await userEvent.click(screen.getByLabelText('Not done yet'))
  expect(rows()).toHaveLength(0)
  expect(screen.getByText('You’ve done all of these')).toBeTruthy()
})

test('a search looks through every topic', async () => {
  open('?topic=Markets')
  await userEvent.type(screen.getByLabelText('Search questions'), 'dice')
  expect(rows()).toHaveLength(total())
  expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(1)
  expect(screen.getByRole('status').textContent).toBe('?q=dice')
})

test('a search finds the difficulty and the note beside a title too', async () => {
  open('?q=medium+dice')
  expect(rows().length).toBeGreaterThan(0)
  expect(screen.getAllByRole('heading', { level: 3 }).filter((h) => !/^Medium/.test(h.textContent!))).toEqual([])
  cleanup()
  open('?role=core&q=texas+instruments')
  expect(rows().length).toBeGreaterThan(0)
})

test('finds a title with a curly apostrophe when a straight one is typed', () => {
  open('?role=consult&q=beautyco’s')
  expect(rows()).toHaveLength(1)
})
