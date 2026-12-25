import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import PracticeProblem from './PracticeProblem'
import PracticeSqlProblem from './PracticeSqlProblem'

const student = { id: 'asha', rollNo: 'ZZ24B101', targetRoles: ['sde'] }
const app = { profile: student, done: [], toggleDone: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))
const live = { waiting: 0 }
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => live }))

beforeEach(() => {
  localStorage.clear()
  app.profile = student
  live.waiting = 0
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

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

  app.profile = { ...student, id: 'bala', rollNo: 'ZZ24B102' }
  open('/practice/cp-pair-sum')
  expect(editor().value).toMatch(/^from typing/)
})

test('when the code service is down, the student hears that JavaScript works, not that their connection is bad', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
  open('/practice/cp-pair-sum')
  write('my python')
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  expect(await screen.findByText(/outside service that runs code is down.*JavaScript still works/)).toBeTruthy()
  expect(screen.queryByText(/connection/)).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Switch to JavaScript' }))
  expect(editor().value).toMatch(/twoSum = function/)
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'python' } })
  expect(editor().value).toBe('my python')
})

test('a query the service never ran is not called wrong', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 503 })))
  open('/practice/sql/sq-popular-branches')
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  expect(await screen.findByText('Your query was not run')).toBeTruthy()
  expect(screen.getByText(/service that runs code is down \(error 503\).*JavaScript still work/)).toBeTruthy()
  expect(screen.queryByText('Not accepted')).toBeNull()
})

test('a waiting challenge shows here too, where there is no sidebar', () => {
  open('/practice/cp-pair-sum')
  expect(screen.queryByRole('link', { name: /^Friends/ })).toBeNull()
  cleanup()
  live.waiting = 1
  open('/practice/cp-pair-sum')
  expect(screen.getByRole('link', { name: /^Friends 1/ }).getAttribute('href')).toBe('/friends?tab=challenges')
})
