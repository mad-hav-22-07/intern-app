import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom'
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
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({ waiting: 2, friendRequests: 1 }) }))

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
  expect(button().textContent).toContain('2 challenges to answer or start, 1 friend request')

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

test('choosing Dark leaves the account menu open', async () => {
  open()
  await userEvent.click(button())
  await userEvent.click(screen.getByRole('button', { name: /^Account: / }))
  await userEvent.click(screen.getByText('Dark'))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
})

test('a paper opened from far down its list starts at the top, and a filter or going back moves nothing', async () => {
  const toTop = vi.spyOn(window, 'scrollTo')
  const router = createMemoryRouter(
    [{ element: <Shell />, children: [{ path: '*', element: <p>The page</p> }] }],
    { initialEntries: ['/mock-exam'] },
  )
  render(<RouterProvider router={router} />)
  toTop.mockClear()

  await act(() => router.navigate('/mock-exam?q=dp'))
  expect(toTop).not.toHaveBeenCalled()
  await act(() => router.navigate('/mock-exam?paper=cr9'))
  expect(toTop).toHaveBeenCalledExactlyOnceWith(0, 0)
  await act(() => router.navigate(-1))
  expect(toTop).toHaveBeenCalledOnce()
})
