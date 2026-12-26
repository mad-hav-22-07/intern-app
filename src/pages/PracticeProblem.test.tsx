import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { askService } from '@/lib/judge'
import PracticeProblem from './PracticeProblem'
import PracticeSqlProblem from './PracticeSqlProblem'

const student = { id: 'asha', rollNo: 'ZZ24B101', targetRoles: ['sde'] }
const app = { profile: student, done: [], toggleDone: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))
const live = { waiting: 0, friendRequests: 0 }
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => live }))

/** Refuses every program but lists its languages, as it really did for days. */
const refuses = async (url: string) => (url.endsWith('/languages') ? Response.json([{ id: 109 }]) : new Response('', { status: 502 }))
const works = async (url: string) =>
  Response.json(url.endsWith('/languages') ? [{ id: 109 }] : { stdout: '', status: { id: 3, description: 'Accepted' } })

let now = Date.now()
beforeEach(async () => {
  // It answered an hour ago, whatever the test before this one did to it.
  vi.useFakeTimers({ toFake: ['Date'], now })
  vi.stubGlobal('fetch', works)
  await askService()
  vi.setSystemTime((now += 3600_000))
  localStorage.clear()
  app.toggleDone.mockClear()
  app.profile = student
  live.waiting = 0
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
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
const pick = (value: string) => fireEvent.change(screen.getByLabelText('Language'), { target: { value } })
const language = () => screen.getByLabelText<HTMLSelectElement>('Language').value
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
  pick('java')
  write('class Mine {}')
  cleanup()

  open('/practice/cp-pair-sum')
  expect(editor().value).toBe('class Mine {}')
  cleanup()

  app.profile = { ...student, id: 'bala', rollNo: 'ZZ24B102' }
  open('/practice/cp-pair-sum')
  expect(language()).toBe('javascript')
  expect(editor().value).toMatch(/twoSum = function/)
})

test('Python written when editors still opened in Python is what opens now', () => {
  localStorage.setItem('ipd.draft.ZZ24B101.cp-pair-sum:python', 'my old python')
  open('/practice/cp-pair-sum')
  expect(editor().value).toBe('my old python')
})

test('a language that can’t run says so when it is picked, before anything is written', async () => {
  vi.stubGlobal('fetch', refuses)
  open('/practice/cp-pair-sum')
  expect(screen.queryByText(/can’t run right now/)).toBeNull()
  pick('cpp')
  await screen.findByText('C++ can’t run right now.')
  write('my c++')

  fireEvent.click(screen.getByRole('button', { name: 'Switch to JavaScript' }))
  expect(language()).toBe('javascript')
  expect(screen.queryByText(/can’t run right now/)).toBeNull()
  expect(document.activeElement).toBe(screen.getByLabelText('Language'))
  pick('cpp')
  expect(editor().value).toBe('my c++')
})

test('when the code service is down, the student hears that JavaScript works, not that their connection is bad', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
  open('/practice/cp-pair-sum')
  pick('python')
  write('my python')
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  expect(await screen.findByText(/outside service that runs code is down.*JavaScript still works/)).toBeTruthy()
  expect(screen.queryByText(/connection/)).toBeNull()
  // Said once, not above the result as well.
  expect(screen.getAllByRole('button', { name: 'Switch to JavaScript' })).toHaveLength(1)
  expect(app.toggleDone).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'Switch to JavaScript' }))
  expect(editor().value).toMatch(/twoSum = function/)
  pick('python')
  expect(editor().value).toBe('my python')
})

test('SQL says that it can’t run before a query is written, and what is left to do', async () => {
  vi.stubGlobal('fetch', refuses)
  open('/practice/sql/sq-popular-branches')
  await screen.findByText('SQL can’t run right now')
  expect(screen.getByRole('link', { name: 'coding problems' }).getAttribute('href')).toBe('/practice?type=code')
})

test('a query the service never ran is not called wrong', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 503 })))
  open('/practice/sql/sq-popular-branches')
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  expect(await screen.findByText('Your query was not run')).toBeTruthy()
  expect(screen.getByText(/service that runs code is down \(error 503\).*SQL can’t run without it/)).toBeTruthy()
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
