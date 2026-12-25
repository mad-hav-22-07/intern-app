import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import Shell from './Shell'

vi.mock('@/context/AppContext', () => ({
  useApp: () => ({
    isAdmin: false,
    profile: { id: 'u1', rollNo: 'ZZ24B101', name: 'Asha Tester', targetRoles: ['quant'] },
    streak: { current: 0, best: 0, todayCount: 0 },
    activity: {},
    dailyGoal: 3,
  }),
}))
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({ waiting: 2 }) }))

beforeAll(() => {
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  // A phone: no media query for a laptop matches.
  const none = Object.assign(new EventTarget(), { matches: false }) as MediaQueryList
  vi.mocked(window.matchMedia).mockReturnValue(none)
})
afterEach(cleanup)

const open = () =>
  render(
    <MemoryRouter initialEntries={['/forum']}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="*" element={<button type="button">On the page</button>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
const button = () => screen.getByRole('button', { name: /^Menu/ })
const menu = () => screen.queryByRole('navigation', { name: 'Main' })

test('on a phone the pages are behind Menu, and the role and what waits are beside it', async () => {
  open()
  expect(menu()).toBeNull()
  expect(screen.getByRole('button', { name: /Preparing for/ }).textContent).toContain('Quant')
  expect(button().textContent).toContain('2')

  await userEvent.click(button())
  await userEvent.click(within(menu()!).getByRole('link', { name: 'Practice' }))
  expect(menu()).toBeNull()
})

test('the page they are already on closes the menu too', async () => {
  open()
  await userEvent.click(button())
  await userEvent.click(within(menu()!).getByRole('link', { name: 'Forum' }))
  expect(menu()).toBeNull()
})

test('Escape closes the menu and gives the focus back to its button', async () => {
  open()
  await userEvent.click(button())
  within(menu()!).getByRole('link', { name: /^Friends/ }).focus()
  await userEvent.keyboard('{Escape}')
  expect(menu()).toBeNull()
  expect(document.activeElement).toBe(button())
})
