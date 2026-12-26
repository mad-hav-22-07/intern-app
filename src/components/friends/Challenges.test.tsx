import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { keepOpen } from '@/components/exam/unsent'
import Challenges from './Challenges'

const MINUTE = 60_000
const exam: ExamPaper = { id: 'e1', title: 'Quant paper', role: 'quant', minutes: 20, questionCount: 1, difficulty: 'Medium' }
const challenge: Challenge = {
  id: 'c1',
  opponent: { id: 'b', name: 'Bala Iyer', rollNo: 'EE23B002', branch: '', targetRoles: [] },
  sentByMe: true,
  examId: 'e1',
  startsInMins: 0,
  startsAt: new Date(Date.now() - 9 * MINUTE).toISOString(),
  closesAt: new Date(Date.now() + 24 * 60 * MINUTE).toISOString(),
  status: 'accepted',
  mine: null,
  theirs: null,
}
vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { rollNo: 'CS23B001' } }) }))
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({ answer: vi.fn() }), useNow: () => Date.now() }))
vi.mock('./useApi', () => ({
  useApi: () => ({ data: [exam] }),
  useAction: () => ({ busy: null, error: null, run: vi.fn() }),
}))
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const show = () => render(<Challenges challenges={[challenge]} />, { wrapper: MemoryRouter })
const startedAgo = (minutes: number) =>
  keepOpen('CS23B001', {
    paper: exam, challenge, startedAt: Date.now() - minutes * MINUTE, idx: 0, picked: [null], flagged: [], visited: [0],
    started: { seed: 's', version: 'v', questions: [{ text: 'q', options: ['a', 'b', 'c', 'd'] }] },
  })

test('a paper not started says how long is left to start it', () => {
  show()
  screen.getByText('You can start now')
  screen.getByRole('link', { name: /^Take the paper: Quant paper/ })
})

test('a paper under way says how long is left of it, not how long there is to start', () => {
  startedAgo(8)
  show()
  screen.getByText('Under way')
  screen.getByText('12 min left')
  expect(screen.queryByText(/left to start/)).toBeNull()
  expect(screen.getByRole('link', { name: /^Carry on: Quant paper/ }).getAttribute('href')).toBe('/mock-exam?challenge=c1')
})

test('a paper whose time ran out while it was closed asks to be sent', () => {
  startedAgo(25)
  show()
  screen.getByText('Your answers haven’t been sent yet')
  screen.getByRole('link', { name: /^Send your answers: Quant paper/ })
})
