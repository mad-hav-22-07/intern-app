import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { dailyFor } from '@/lib/daily'
import Daily from './Daily'

const app = { profile: { id: 'u1', rollNo: 'ZZ24B101', targetRoles: ['fmcg'] }, solvedDaily: [] as string[], markDailySolved: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime('2026-12-24T23:50:00+05:30')
  localStorage.clear()
  app.profile.targetRoles = ['fmcg']
  app.solvedDaily = []
  app.markDailySolved.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const page = (
  <MemoryRouter>
    <Daily />
  </MemoryRouter>
)
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const options = () => screen.getAllByRole('button').filter((b) => /^[A-D]/.test(b.textContent!))
/** Picks the first option of every question. */
const answerAll = () => {
  while (options().some((o) => !(o as HTMLButtonElement).disabled)) {
    fireEvent.click(options().find((o) => !(o as HTMLButtonElement).disabled)!)
  }
}

test('a page left open past midnight does not mark the new challenge as done', async () => {
  render(page)
  answerAll()
  expect(app.markDailySolved).toHaveBeenCalledTimes(1)

  app.solvedDaily = [app.markDailySolved.mock.calls[0][0]]
  await wait(11 * 60_000)
  expect(screen.getByRole('heading', { name: dailyFor('fmcg')!.title })).toBeTruthy()
  expect(app.markDailySolved).toHaveBeenCalledTimes(1)
  expect(options().every((o) => !(o as HTMLButtonElement).disabled)).toBe(true)
})

test('shows the question of the current role, with no second way to choose one', () => {
  app.profile.targetRoles = ['fmcg', 'core']
  localStorage.setItem('ipd.role.v1:u1', 'core')
  render(page)
  screen.getByRole('heading', { name: dailyFor('core')!.title })
  expect(screen.queryByRole('button', { name: /^FMCG/ })).toBeNull()
})

test('a set that did not save can be saved again', async () => {
  render(page)
  answerAll()
  expect(screen.queryByRole('button', { name: 'Save again' })).toBeNull()

  await wait(3000)
  fireEvent.click(screen.getByRole('button', { name: 'Save again' }))
  expect(app.markDailySolved.mock.calls[1]).toEqual(app.markDailySolved.mock.calls[0])
})

test('an answer written in words is there again after a reload', () => {
  app.profile.targetRoles = ['consult']
  const { unmount } = render(page)
  fireEvent.change(screen.getByRole('textbox', { name: 'Your answer' }), { target: { value: 'Start from households' } })
  unmount()
  render(page)
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('Start from households')
})
