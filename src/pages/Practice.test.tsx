import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Practice from './Practice'

const app = { profile: { id: 'asha', targetRoles: ['sde', 'consult'] as string[] }, done: [] as string[] }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

beforeEach(() => {
  localStorage.clear()
  app.profile = { id: 'asha', targetRoles: ['sde', 'consult'] }
  app.done = []
})
afterEach(cleanup)

const open = (path = '/practice') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Practice />
    </MemoryRouter>,
  )
const topics = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
const titles = () =>
  screen
    .getAllByRole('link')
    .filter((a) => a.getAttribute('href')?.startsWith('/practice/'))
    .map((a) => a.textContent)
const topic = (name: RegExp) => screen.getByRole('link', { name })

test('shows the current role by topic, and keeps the rest one click away', async () => {
  open()
  expect(topics()[0]).toBe('Arrays and hashing')
  expect(topics().at(-1)).toBe('SQL')
  expect(titles()).not.toContain('Tea and coffee on campus')

  await userEvent.click(topic(/^Cases/))
  expect(topics()).toEqual(['Cases'])
  expect(titles()).toContain('Tea and coffee on campus')
})

test('a consulting student starts with cases', () => {
  open('/practice?role=consult')
  expect(topics()).toEqual(['Business cases', 'Guesstimates', 'Product cases'])
})

test('a search looks through what other roles are asked too', async () => {
  open()
  await userEvent.type(screen.getByRole('searchbox'), 'laundry')
  expect(titles()).toEqual(['Sunday at the hostel laundry'])
})

test('addresses from before still open the same problems', () => {
  app.done = ['pc-hostel-laundry', 'pc-loss-making-centre']
  open('/practice?type=cases&topic=Product&status=solved')
  expect(titles()).toContain('Sunday at the hostel laundry')
  cleanup()

  open('/practice?role=consult&type=cases&topic=Business&difficulty=Easy&status=unsolved')
  expect(titles()).toEqual(['Cycles on campus: per ride or a pass?'])
  cleanup()

  open('/practice?role=sde&type=sql')
  expect(topics()).toEqual(['SQL'])
  cleanup()

  open('/practice?topic=Hash+map')
  expect(titles()).toContain('Pair Sum')
})

test('nothing found leads back to the list, and no role leads to choosing one', async () => {
  open('/practice?q=zebra')
  expect(screen.getByText('Nothing matches')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(titles()).toContain('Pair Sum')
  cleanup()

  app.profile = { id: 'new', targetRoles: [] }
  open()
  expect(screen.getByRole('link', { name: 'Choose roles' })).toBeTruthy()
})
