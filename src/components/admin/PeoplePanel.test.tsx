import type { PeopleStats } from '@shared/contracts/admin'
import { shiftDay } from '@shared/streak'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '@/lib/api'
import PeoplePanel from './PeoplePanel'

const tally = (today: number, week: number, total: number) => ({ today, week, total })
const stats: PeopleStats = {
  readAt: '2026-12-30T12:00:30.000Z',
  joined: tally(1, 9, 123),
  active: tally(12, 40, 98),
  posts: tally(2, 11, 57),
  comments: tally(0, 30, 140),
  friendships: tally(3, 8, 61),
  challenges: tally(0, 0, 0),
  aiQuestions: tally(21, 90, 300),
  days: Array.from({ length: 30 }, (_, i) => ({ day: shiftDay('2026-12-30', i - 29), joined: i === 28 ? 4 : 0, active: i })),
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('shows the counts, and lets the keyboard read each day of a chart', async () => {
  vi.spyOn(api, 'get').mockResolvedValue(stats)
  render(<PeoplePanel />)
  expect(await screen.findByText('123')).toBeTruthy()
  const questions = within(screen.getByText('Blue Book questions answered by AI').closest('tr')!)
  expect(questions.getAllByRole('cell').map((c) => c.textContent)).toEqual([
    'Blue Book questions answered by AI', '21', '90', '300',
  ])

  const chart = screen.getByRole('slider', { name: 'Joined each day' })
  expect(chart.getAttribute('aria-valuetext')).toBe('Today: 0')
  chart.focus()
  await userEvent.keyboard('{ArrowRight}{ArrowLeft}')
  expect(chart.getAttribute('aria-valuetext')).toBe('Tue 29 Dec: 4')
})
