import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import ResetPassword from './ResetPassword'

vi.mock('@/context/AppContext', () => ({ useApp: () => ({ signIn: vi.fn() }) }))
vi.mock('@/lib/auth', async (original) => ({
  ...(await original<typeof import('@/lib/auth')>()),
  requestPasswordReset: async () => ({ ok: true }),
  resetPassword: async () => ({ ok: false, error: 'That code has expired. Ask for a new one.' }),
}))
afterEach(() => {
  cleanup()
  sessionStorage.clear()
})

test('changing the address clears what was wrong with the last code', async () => {
  render(<ResetPassword />, { wrapper: MemoryRouter })
  const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
  await userEvent.type(screen.getByLabelText('Roll number or institute email'), 'zz24b201')
  await press('Send code')
  await userEvent.type(screen.getByLabelText('Code from the email'), '123456')
  await userEvent.type(screen.getByLabelText('New password'), 'monsoon2026')
  await press('Set password and sign in')
  screen.getByRole('alert')
  await press('Change address')
  expect(screen.queryByRole('alert')).toBeNull()
})
