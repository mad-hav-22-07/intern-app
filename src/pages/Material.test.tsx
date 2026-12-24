import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import Material from './Material'

const app = { profile: { id: 'u1', targetRoles: ['quant', 'sde'] }, done: [] as string[], toggleDone: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

const open = (search = '') =>
  render(<Material />, { wrapper: ({ children }) => <MemoryRouter initialEntries={[`/material${search}`]}>{children}</MemoryRouter> })
const topics = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)

afterEach(() => {
  cleanup()
  localStorage.clear()
  app.done = []
})

test('shows one role’s topics, then what every role needs', () => {
  open()
  expect(topics()).toEqual([
    'Probability and statistics',
    'Puzzles',
    'Markets and games',
    'Mental maths',
    'Coding and maths',
    'Resume',
    'For every role',
  ])
})

test('ticks a reading, and "Not finished yet" leaves it out', async () => {
  open()
  await userEvent.click(screen.getByRole('checkbox', { name: '18.600 past exams done' }))
  expect(app.toggleDone).toHaveBeenCalledWith('q-18600')

  cleanup()
  app.done = ['q-18600']
  open()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Not finished yet' }))
  expect(screen.queryByText('18.600 past exams')).toBeNull()
  expect(screen.getByText('Fifty Challenging Problems in Probability')).toBeTruthy()
})
