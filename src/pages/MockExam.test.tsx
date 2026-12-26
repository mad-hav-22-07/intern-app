import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AttemptSummary } from '@shared/contracts/attempts'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { ROUNDS } from '@/components/friends/papers'
import { BORROWED_PAPERS } from '@/data/examTemplates'
import type { RoleId } from '@/data/roles'
import MockExam from './MockExam'

const app = { profile: { id: 'u1', rollNo: 'ZZ24B101', targetRoles: ['sde', 'quant'] as RoleId[] } }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({ challenges: [] }), useNow: () => Date.now() }))

const paper = (id: string, title: string, role: RoleId): ExamPaper => ({
  id,
  title,
  role,
  minutes: 30,
  questionCount: 20,
  difficulty: 'Medium',
})
const exams = [
  paper('e1', 'CS fundamentals', 'sde'),
  paper('e3', 'Probability', 'quant'),
  paper('e4', 'Guesstimates', 'consult'),
  paper('e7', 'Aptitude and verbal', 'fmcg'),
]
const last: AttemptSummary = {
  id: 'a1',
  kind: 'mcq',
  paperId: 'e1',
  title: 'CS fundamentals',
  role: 'sde',
  minutes: 30,
  score: 12,
  total: 20,
  durationSecs: 900,
  finishedAt: '2026-12-24T10:00:00.000Z',
  opponent: null,
  saved: true,
}
const challenge: Challenge = {
  id: 'c1',
  opponent: { id: 'b', name: 'Bala Iyer', rollNo: 'ZZ24B102', branch: '', targetRoles: [] },
  sentByMe: false,
  examId: 'e4',
  startsInMins: 0,
  startsAt: new Date(Date.now() - 60_000).toISOString(),
  closesAt: new Date(Date.now() + 86_400_000).toISOString(),
  status: 'accepted',
  mine: null,
  theirs: null,
}

const replies: Record<string, unknown> = {}
beforeEach(() => {
  localStorage.clear()
  Object.assign(replies, { '/api/exams': exams, '/api/attempts': [last], '/api/friends/challenges': [challenge] })
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    if (!replies[path]) throw new TypeError('offline')
    return new Response(JSON.stringify(replies[path]))
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = (search = '') => {
  const router = createMemoryRouter([{ path: '/mock-exam', element: <MockExam /> }], { initialEntries: [`/mock-exam${search}`] })
  render(<RouterProvider router={router} />)
}
const section = (name: string) => within(screen.getByRole('heading', { name }).closest('section')!)

test('lists the papers of the current role, and what it borrows last under its own heading', async () => {
  open()
  await screen.findByText('CS fundamentals')
  expect(screen.queryByText('Probability')).toBeNull()
  for (const round of ROUNDS.filter((r) => r.role === 'quant')) expect(screen.queryByText(round.title)).toBeNull()
  section('Borrowed from other roles').getByText('Aptitude and verbal')
  const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
  expect(headings.slice(-2)).toEqual(['Borrowed from other roles', 'Before an online test'])
})

test('a paper taken before shows the last score, which opens its review', async () => {
  open()
  const review = await screen.findByRole('link', { name: 'Review your last try at CS fundamentals, 12 of 20' })
  expect(review.getAttribute('href')).toBe('/attempts/a1')
  section('Multiple choice').getByText('1 of 1 taken')
})

test('coding rounds are still there when the other papers fail to load, and those can be tried again', async () => {
  delete replies['/api/exams']
  open()
  screen.getByText('One string problem')
  const again = await screen.findByRole('button', { name: 'Try again' })
  replies['/api/exams'] = exams
  await userEvent.click(again)
  await screen.findByText('CS fundamentals')
})

test('a paper opens from its own address, and one that is gone says so', async () => {
  open('?paper=e4')
  await screen.findByRole('heading', { name: 'Guesstimates' })
  screen.getByRole('button', { name: 'Start' })
  cleanup()

  open('?paper=e99')
  await screen.findByRole('heading', { name: 'This paper isn’t on the site' })
})

test('a friend’s challenge opens whatever the current role is', async () => {
  open('?challenge=c1')
  await screen.findByRole('heading', { name: 'Guesstimates' })
  screen.getByText('Bala Iyer')
  screen.getByRole('button', { name: 'Start' })
})

test('a paper or a challenge under way is carried on with, without its rules or its lobby', async () => {
  const underWay = (exam: ExamPaper, startedAt: number, of?: Challenge) => ({
    paper: exam,
    challenge: of,
    started: { seed: 's1', version: 'v1', questions: [{ text: 'How many?', options: ['1', '2'] }] },
    startedAt,
    idx: 0,
    picked: [1],
    flagged: [],
    visited: [0],
  })
  localStorage.setItem('ipd.paper.ZZ24B101.e1', JSON.stringify(underWay(exams[0], Date.now())))
  localStorage.setItem('ipd.paper.ZZ24B101.c1', JSON.stringify(underWay(exams[2], Date.now(), challenge)))
  open()
  expect((await screen.findByRole('link', { name: 'Carry on: CS fundamentals' })).getAttribute('href')).toBe('/mock-exam?paper=e1')
  cleanup()

  open('?paper=e1')
  await screen.findByText('How many?')
  cleanup()

  open('?challenge=c1')
  await screen.findByText('How many?')
  screen.getByText('Challenge with Bala Iyer. 1 of 1 answered.')
})

test('every borrowed paper belongs to another role', () => {
  const roleOf = new Map([...exams, ...ROUNDS].map((p) => [p.id, p.role]))
  for (const [role, ids] of Object.entries(BORROWED_PAPERS)) {
    const from = ids.map((id) => roleOf.get(id))
    expect(from).not.toContain(undefined)
    expect(from).not.toContain(role)
  }
})
