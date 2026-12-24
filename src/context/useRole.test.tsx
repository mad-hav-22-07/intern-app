import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { useRole } from './useRole'

const app = { profile: { id: 'asha', targetRoles: ['quant', 'sde'] } }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

function Page() {
  const { role, choose } = useRole()
  return (
    <>
      <h1>{role?.id ?? 'none'}</h1>
      <button onClick={() => choose('quant')}>Quant</button>
      <button onClick={() => choose('sde')}>SDE</button>
      <output>{useLocation().search}</output>
    </>
  )
}
const open = (search = '') => render(<Page />, { wrapper: ({ children }) => <MemoryRouter initialEntries={[`/${search}`]}>{children}</MemoryRouter> })
const shown = () => screen.getByRole('heading').textContent

afterEach(() => {
  cleanup()
  localStorage.clear()
  app.profile = { id: 'asha', targetRoles: ['quant', 'sde'] }
})

test('starts on the first role and remembers a change, for that student only', async () => {
  open()
  expect(shown()).toBe('quant')
  await userEvent.click(screen.getByText('SDE'))
  expect(shown()).toBe('sde')

  cleanup()
  open()
  expect(shown()).toBe('sde')

  cleanup()
  app.profile = { id: 'bala', targetRoles: ['quant', 'sde'] }
  open()
  expect(shown()).toBe('quant')
})

test('the role in the address wins, and switching takes it out', async () => {
  open('?role=sde&topic=Graphs&q=cycle')
  expect(shown()).toBe('sde')
  await userEvent.click(screen.getByText('Quant'))
  expect(shown()).toBe('quant')
  expect(screen.getByRole('status').textContent).toBe('?q=cycle')
})

test('a link to a role that isn’t theirs is not remembered', () => {
  open('?role=finance')
  expect(shown()).toBe('finance')
  cleanup()
  open()
  expect(shown()).toBe('quant')
})

test('ignores a role that was dropped, and one that doesn’t exist', () => {
  localStorage.setItem('ipd.role.v1:asha', 'core')
  open('?role=constructor')
  expect(shown()).toBe('quant')
})
