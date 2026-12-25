import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ExamPaper } from '@shared/contracts/exams'
import type { RoleId } from '@/data/roles'
import ChallengeModal from './ChallengeModal'
import { ROUNDS } from './papers'

vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { id: 'u1', targetRoles: ['sde', 'quant'] } }) }))

vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({ refresh: async () => {} }) }))

const bala = { id: 'b', name: 'Bala Iyer', rollNo: 'ZZ24B102', branch: '', targetRoles: [] }
const paper = (id: string, title: string, role: RoleId): ExamPaper => ({
  id,
  title,
  role,
  minutes: 30,
  questionCount: 20,
  difficulty: 'Medium',
})
const exams = [paper('e1', 'CS fundamentals', 'sde'), paper('e3', 'Probability', 'quant'), paper('e8', 'Mechanical fundamentals', 'core')]

beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(exams)))))
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

async function show(role: RoleId, examId?: string) {
  localStorage.setItem('ipd.role.v1:u1', role)
  render(<ChallengeModal friends={[bala]} examId={examId} onClose={() => {}} />, { wrapper: MemoryRouter })
  const select = await screen.findByLabelText<HTMLSelectElement>('Paper')
  const [first, ...others] = [...select.querySelectorAll('optgroup')].map((group) => ({
    label: group.label,
    ids: [...group.children].map((option) => (option as HTMLOptionElement).value),
  }))
  return { picked: select.value, first, others }
}
const roundsFor = (role: RoleId) => ROUNDS.filter((r) => r.role === role).map((r) => r.id)

test('the current role’s papers come first, under its name, and one of them is picked', async () => {
  const quant = await show('quant')
  expect(quant.first).toEqual({ label: 'Quant', ids: ['e3', ...roundsFor('quant')] })
  expect(quant.picked).toBe('e3')
  expect(quant.others.find((g) => g.label === 'SDE')!.ids).toEqual(['e1', ...roundsFor('sde')])
  cleanup()

  const sde = await show('sde')
  expect(sde.first.label).toBe('SDE')
  expect(sde.picked).toBe('e1')
})

test('a paper chosen on Mock exams stays chosen, whatever its role', async () => {
  expect((await show('quant', 'e8')).picked).toBe('e8')
})

test('sends minutes and no time, after saying what will happen, and opens the start page', async () => {
  const Address = () => useLocation().pathname + useLocation().search
  render(<><ChallengeModal friends={[bala]} onClose={() => {}} /><Address /></>, { wrapper: MemoryRouter })
  expect((await screen.findByRole<HTMLInputElement>('radio', { name: 'Now' })).checked).toBe(true)
  screen.getByText('Starts when Bala Iyer accepts. You then each have 24 hours to take it.')
  await userEvent.click(screen.getByRole('radio', { name: 'In 5 min' }))
  screen.getByText('Starts 5 min after Bala Iyer accepts. You then each have 24 hours to take it.')

  const fetch = vi.fn(async (_path: string, _init: RequestInit) => new Response(JSON.stringify({ id: 'c1' })))
  vi.stubGlobal('fetch', fetch)
  await userEvent.click(screen.getByRole('button', { name: 'Send challenge' }))
  await screen.findByText('/mock-exam?challenge=c1')
  expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toEqual({ opponentId: 'b', examId: 'e1', startsInMins: 5 })
})
