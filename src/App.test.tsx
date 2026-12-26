import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import App from './App'

vi.mock('@shared/interviewsOpen', () => ({ INTERVIEWS_OPEN: false }))
vi.mock('@/context/AppContext', () => ({
  useApp: () => ({
    signedIn: true,
    isAdmin: false,
    profile: { id: 'u1', rollNo: 'ZZ24B101', name: 'Asha Tester', targetRoles: ['quant'] },
    streak: { current: 0, best: 0, todayCount: 0 },
    activity: {},
    dailyGoal: 3,
    done: [],
    solvedDaily: [],
    registered: [],
  }),
}))
vi.mock('@/context/ChallengesContext', () => ({
  ChallengesProvider: ({ children }: { children: React.ReactNode }) => children,
  useChallenges: () => ({ waiting: 0, friendRequests: 0 }),
}))
vi.mock('@/hooks/useContests', () => ({ useContests: () => ({ all: [], loading: false, error: null }) }))

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = () => {}
  Element.prototype.scrollIntoView = () => {}
  window.scrollTo = () => {}
  vi.stubGlobal('fetch', async () => Response.json({ on: true, questionsLeftToday: 12 }))
})
afterEach(cleanup)

const INTERVIEWS = /mock interview|exam or interview|or an interview|AI interviewer/i

test('while mock interviews are closed, their address leads to Home, and the menu, Home, the tour and the guide leave them out', async () => {
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: ['/mock-interview?interview=iv-1'] })
  render(<RouterProvider router={router} />)
  // Home opens the tour for someone new.
  const tour = await screen.findByRole('dialog')
  expect(router.state.location.pathname + router.state.location.search).toBe('/')
  const menu = screen.getByRole('navigation', { name: 'Main' })
  expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual([
    'Home', 'Study material', 'Practice', 'Question bank', 'Mock exams', 'My attempts', 'Blue Book', 'Competitions', 'Assistant', 'Forum', 'Friends',
  ])
  expect(document.querySelector('[data-tour="goal"]')!.outerHTML).not.toMatch(INTERVIEWS)

  let said = ''
  for (let step = 1; step <= 8; step++) {
    said += tour.textContent
    await userEvent.keyboard('{ArrowRight}')
  }
  expect(said).toContain('The five pages in this panel')
  expect(said).toContain('8 of 8')
  expect(said).not.toMatch(INTERVIEWS)

  await userEvent.click(screen.getByRole('link', { name: 'Open the site guide' }))
  await screen.findByRole('heading', { name: 'Site guide' })
  expect(screen.getByRole('main').textContent).not.toMatch(INTERVIEWS)
})
