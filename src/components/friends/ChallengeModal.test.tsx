import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ExamPaper } from '@shared/contracts/exams'
import type { RoleId } from '@/data/roles'
import ChallengeModal from './ChallengeModal'
import { ROUNDS } from './papers'

vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { id: 'u1', targetRoles: ['sde', 'quant'] } }) }))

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
  render(<ChallengeModal friends={[bala]} examId={examId} onClose={() => {}} onSent={() => {}} />, { wrapper: MemoryRouter })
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
