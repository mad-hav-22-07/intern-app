import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AttemptSummary } from '@shared/contracts/attempts'
import { keepRound } from '@/components/exam/endedRounds'
import { ROUNDS } from '@/components/friends/papers'
import Attempts from './Attempts'

vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { id: 'u1', rollNo: 'ZZ24B101', targetRoles: ['sde', 'quant'] } }) }))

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

test('lists the current role, and counts the other roles with a way to see them', async () => {
  show(attempt('Trees', 'sde'), attempt('Mental maths', 'quant'), attempt('Guesstimates', 'consult'))
  await screen.findByText('Trees')
  expect(screen.queryByText('Mental maths')).toBeNull()
  // They aren't preparing for consulting. A friend's challenge can still leave a paper there.
  await userEvent.click(screen.getByRole('link', { name: '1 for Consulting' }))
  await screen.findByText('Guesstimates')
  expect(screen.queryByText('Trees')).toBeNull()
  screen.getByRole('link', { name: '1 for SDE' })
})

test('with nothing for this role, it still leads to the role that has some', async () => {
  show(attempt('Mental maths', 'quant'))
  await screen.findByText('No finished papers for SDE yet')
  await userEvent.click(screen.getByRole('link', { name: '1 for Quant' }))
  await screen.findByText('Mental maths')
})

test('one whose paper has no role is listed under every role', async () => {
  show(attempt('Something old', null))
  await screen.findByText('Something old')
  expect(screen.queryByText(/For other roles/)).toBeNull()
})

test('a round the judge hasn’t answered for is listed with the rest, and opens', async () => {
  const round = ROUNDS.find((r) => r.id === 'cr2')!
  const waiting = { lang: 'python', code: 'pass', cppStandard: 'c++17', sentAt: 0 } as const
  keepRound('ZZ24B101', {
    id: 'r1',
    round,
    subs: {},
    unjudged: { [round.problemIds[0]]: waiting },
    startedAt: 0,
    endedAt: Date.now(),
    durationSecs: 60,
    tabSwitches: 0,
    fullscreenExits: 0,
    blockedPastes: 0,
  })
  show(attempt('Trees', 'sde'))
  await screen.findByText('Trees')
  screen.getByText('Not judged yet')
  expect(screen.getByRole('link', { name: /^Open One array problem/ }).getAttribute('href')).toBe('/attempts/r1')
})
