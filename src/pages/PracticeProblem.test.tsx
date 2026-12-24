import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import PracticeProblem from './PracticeProblem'
import PracticeSqlProblem from './PracticeSqlProblem'

const app = { profile: { rollNo: 'ZZ24B101' }, done: [], toggleDone: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

beforeEach(() => localStorage.clear())
afterEach(cleanup)

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/practice/sql/:problemId" element={<PracticeSqlProblem />} />
        <Route path="/practice/:problemId" element={<PracticeProblem />} />
      </Routes>
    </MemoryRouter>,
  )
const editor = () => screen.getByLabelText<HTMLTextAreaElement>(/^Code editor|^SQL query/)
const write = (value: string) => fireEvent.change(editor(), { target: { value } })

test.each(['/practice/cp-pair-sum', '/practice/sql/sq-popular-branches'])(
  'what was written at %s survives leaving the page, until it is reset',
  (path) => {
    open(path)
    const starter = editor().value
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull()
    write('half an answer')
    cleanup()

    open(path)
    expect(editor().value).toBe('half an answer')
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Reset' })[1])
    expect(editor().value).toBe(starter)
    cleanup()

    open(path)
    expect(editor().value).toBe(starter)
  },
)

test('the language is remembered with the code, and another student sees neither', () => {
  open('/practice/cp-pair-sum')
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'java' } })
  write('class Mine {}')
  cleanup()

  open('/practice/cp-pair-sum')
  expect(editor().value).toBe('class Mine {}')
  cleanup()

  app.profile = { rollNo: 'ZZ24B102' }
  open('/practice/cp-pair-sum')
  expect(editor().value).toMatch(/^from typing/)
})
