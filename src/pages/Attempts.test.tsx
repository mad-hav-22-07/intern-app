import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AttemptSummary } from '@shared/contracts/attempts'
import Attempts from './Attempts'

vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { id: 'u1', targetRoles: ['sde', 'quant'] } }) }))

const attempt = (title: string, role: AttemptSummary['role']): AttemptSummary => ({
  id: crypto.randomUUID(),
  kind: 'mcq',
  paperId: 'e4',
  title,
  role,
  minutes: 20,
  score: 3,
  total: 8,
  durationSecs: 90,
  finishedAt: '2026-12-24T10:00:00.000Z',
  opponent: null,
  saved: true,
})

function show(...attempts: AttemptSummary[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(attempts))))
  render(<Attempts />, { wrapper: MemoryRouter })
}
beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('lists the current role, and keeps a paper no switch would show', async () => {
  show(attempt('Trees', 'sde'), attempt('Mental maths', 'quant'), attempt('Guesstimates', 'consult'))
  await screen.findByText('Trees')
  expect(screen.queryByText('Mental maths')).toBeNull()
  const others = screen.getByRole('heading', { name: 'For roles you aren’t preparing for' }).closest('section')!
  expect(others.textContent).toContain('Guesstimates')
})

test('with nothing for this role, it leads to the role that has some', async () => {
  show(attempt('Mental maths', 'quant'))
  await screen.findByText('No finished papers for SDE yet')
  await userEvent.click(screen.getByRole('link', { name: 'See the ones for Quant' }))
  await screen.findByText('Mental maths')
})
