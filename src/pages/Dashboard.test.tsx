import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import Dashboard from './Dashboard'

const setProfile = vi.fn()
vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { targetRoles: [] }, setProfile }) }))
afterEach(cleanup)

test('choosing roles saves once, and says so when it fails', async () => {
  let fail = (_: Error) => {}
  setProfile.mockImplementation(() => new Promise((_, reject) => (fail = reject)))
  render(<Dashboard />, { wrapper: MemoryRouter })
  await userEvent.click(screen.getByRole('checkbox', { name: /^SDE/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
  await userEvent.click(screen.getByRole('button', { name: 'Saving…' }))
  expect(setProfile.mock.calls).toEqual([[{ targetRoles: ['sde'] }]])

  fail(new Error("Can't reach the server. Check your connection and try again."))
  expect((await screen.findByRole('alert')).textContent).toContain("Can't reach the server")
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save and continue' }).disabled).toBe(false)
})
