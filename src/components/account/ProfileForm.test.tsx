import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import type { Profile } from '@shared/contracts/me'
import { ApiError } from '@/lib/api'
import { hasUnsaved } from '@/lib/unsaved'
import { ProfileForm } from './ProfileForm'

afterEach(cleanup)

const profile: Profile = {
  id: 'a3f0c9de-0000-4000-8000-000000000001',
  email: 'me23b000@smail.iitm.ac.in',
  rollNo: 'ME23B000',
  name: 'Asha Rao',
  branch: '',
  year: '',
  cgpa: '',
  targetRoles: [],
  isAdmin: false,
}

test('the server’s complaint shows on the field it is about, and goes away on edit', async () => {
  const onSave = vi.fn(async () => {
    throw new ApiError(400, 'invalid', 'cgpa: Enter a CGPA from 0 to 10, like 8.74.')
  })
  render(<ProfileForm profile={profile} onSave={onSave} />)
  const cgpa = screen.getByLabelText('CGPA')
  await userEvent.type(cgpa, '87')
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(onSave).toHaveBeenCalledWith({ name: 'Asha Rao', branch: '', year: '', cgpa: '87' })
  expect(screen.getByRole('alert').textContent).toBe('Enter a CGPA from 0 to 10, like 8.74.')
  expect(cgpa.getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(cgpa)
  await userEvent.type(cgpa, '{Backspace}')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('a dropped connection keeps what was typed', async () => {
  render(<ProfileForm profile={profile} onSave={() => Promise.reject(new ApiError(0, 'offline', 'Can’t reach the server.'))} />)
  expect(hasUnsaved()).toBe(false)
  await userEvent.type(screen.getByLabelText('Full name'), ' K')
  expect(hasUnsaved()).toBe(true)
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Can’t reach the server.')
  expect(screen.getByLabelText<HTMLInputElement>('Full name').value).toBe('Asha Rao K')
})
