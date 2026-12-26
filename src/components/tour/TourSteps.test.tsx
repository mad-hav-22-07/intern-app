import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import Shell from '@/components/layout/Shell'
import Guide from '@/pages/Guide'

vi.mock('@shared/interviewsOpen', () => ({ INTERVIEWS_OPEN: true }))

const app = {
  isAdmin: true,
  profile: { id: 'u1', rollNo: 'ZZ24B101', name: 'Asha Tester', targetRoles: ['quant'] as string[] },
  streak: { current: 0, best: 0, todayCount: 0 },
  activity: {},
  dailyGoal: 3,
}
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({ waiting: 0, friendRequests: 0 }) }))

// jsdom has no dialogs. The browser's part, such as holding the focus, is checked by the tester feature.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = () => {}
  Element.prototype.scrollIntoView = () => {}
  window.scrollTo = () => {}
})
const claudeIs = (on: boolean) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ on, questionsLeftToday: 12 }))))
beforeEach(() => claudeIs(true))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  app.profile = { ...app.profile, rollNo: 'ZZ24B101', targetRoles: ['quant'] }
})

const open = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="/guide" element={<Guide />} />
          <Route path="*" element={<p>A page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
const box = () => screen.queryByRole('dialog')
/** The steps are loaded when the tour starts. */
const opened = () => screen.findByRole('dialog')

test('opens by itself once for each student, on Home, once they have a role', async () => {
  open('/forum')
  expect(box()).toBeNull()
  cleanup()
  app.profile.targetRoles = []
  open()
  expect(box()).toBeNull()
  cleanup()
  app.profile.targetRoles = ['quant']
  open()
  expect((await opened()).textContent).toContain('You’re preparing for Quant')
  await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
  expect(box()).toBeNull()
  cleanup()
  open()
  expect(box()).toBeNull()

  cleanup()
  app.profile = { ...app.profile, rollNo: 'ZZ24B102' }
  open()
  await opened()
})

test('waits while another dialog is asking something', async () => {
  const question = document.body.appendChild(document.createElement('div'))
  question.setAttribute('role', 'dialog')
  open()
  expect(localStorage).toHaveLength(0)
  question.remove()
  cleanup()
  open()
  await opened()
})

test('someone with no role yet can take it, without the step about the role', async () => {
  app.profile.targetRoles = []
  open('/forum')
  await userEvent.click(screen.getByRole('button', { name: /^Account/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Take the tour' }))
  expect((await opened()).textContent).toContain('1 of 7')
})

test('the tour and the guide leave out no page in the sidebar', async () => {
  open()
  const sidebar = [...document.querySelectorAll('aside nav a')].map((a) => a.textContent!)
  expect(sidebar.length).toBeGreaterThan(10)
  await opened()
  let said = ''
  for (let i = 0; i < 8; i++) {
    said += box()!.textContent
    await userEvent.keyboard('{ArrowRight}')
  }
  for (const name of sidebar) if (name !== 'Home' && name !== 'Admin') expect(said).toContain(name)

  await userEvent.click(screen.getByRole('link', { name: 'Open the site guide' }))
  expect(box()).toBeNull()
  for (const name of sidebar) within(screen.getByRole('main')).getByRole('link', { name: new RegExp(`^${name}`) })
})

test('without a Claude key neither the tour nor the guide promises anything that needs it', async () => {
  claudeIs(false)
  open()
  await userEvent.keyboard('{ArrowRight}{ArrowRight}')
  await waitFor(() => expect(box()!.textContent).toContain('answer in writing, against the clock'))
  expect(box()!.textContent).not.toMatch(/\bAI\b/)
  await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
  expect(box()!.textContent).toContain('It isn’t switched on yet')
  cleanup()

  open('/guide')
  const main = screen.getByRole('main')
  await within(main).findByText('Will answer your questions. It isn’t switched on yet')
  expect(main.textContent).not.toMatch(/\bAI\b/)
})
