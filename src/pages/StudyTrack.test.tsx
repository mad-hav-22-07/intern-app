import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import StudyTrack from './StudyTrack'

const app = { done: [] as string[], toggleDone: vi.fn(), setManyDone: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

afterEach(() => {
  cleanup()
  app.toggleDone.mockClear()
  app.setManyDone.mockClear()
})

const open = (track: string, done: string[]) => {
  app.done = done
  render(
    <MemoryRouter initialEntries={[`/study/${track}`]}>
      <Routes>
        <Route path="/study/:trackId" element={<StudyTrack />} />
      </Routes>
    </MemoryRouter>,
  )
}
const box = (name: RegExp) => screen.getByRole('checkbox', { name })

test('a LeetCode question ticked in one list is ticked in the others', async () => {
  open('neetcode-150', ['nc75-3'])
  expect(box(/Two Sum$/).getAttribute('aria-checked')).toBe('true')

  await userEvent.click(box(/Two Sum$/))
  const [ids, value] = app.setManyDone.mock.calls[0]
  expect(value).toBe(false)
  expect(ids).toEqual(expect.arrayContaining(['lc-two-sum', 'nc75-3', 'nc150-3', 'nc250-4']))

  await userEvent.click(box(/Valid Anagram$/))
  expect(app.toggleDone.mock.calls).toEqual([['nc150-2']])
})

test('lectures that share a link are still separate items', () => {
  open('mit-prob', ['mit-l1'])
  expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(1)
})
