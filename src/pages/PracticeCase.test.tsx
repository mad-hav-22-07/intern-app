import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CASES, caseTexts } from '@/data/cases'
import { doneKind } from '@/lib/browserProgress'
import Practice from './Practice'
import PracticeCase from './PracticeCase'

const app = { profile: { rollNo: 'ZZ24B101' }, done: [] as string[], toggleDone: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

const ID = 'pc-loss-making-centre'
const { followUps, solution, mistakes } = (await caseTexts('Business'))[ID]

beforeEach(() => {
  localStorage.clear()
  app.profile = { rollNo: 'ZZ24B101' }
  app.done = []
  app.toggleDone.mockClear()
})
afterEach(cleanup)

const open = (path = `/practice/case/${ID}`) =>
  act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Suspense>
          <Routes>
            <Route path="/practice" element={<Practice />} />
            <Route path="/practice/case/:caseId" element={<PracticeCase />} />
          </Routes>
        </Suspense>
      </MemoryRouter>,
    )
  })
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const shows = (text: string) => screen.queryByText(text) !== null
const box = () => screen.findByLabelText<HTMLTextAreaElement>('Your structure and answer')

test('questions open one at a time, answers only when asked for, and the solution last', async () => {
  await open()
  for (const [i, { question, answer }] of followUps.entries()) {
    const heading = `${i + 1}. ${question}`
    expect(shows(heading)).toBe(false)
    expect(shows(solution[0])).toBe(false)

    await press(`Open question ${i + 1} of ${followUps.length}`)
    expect(document.activeElement?.textContent).toBe(heading)
    expect(shows(answer)).toBe(false)

    await press(`Show a good answer to question ${i + 1}`)
    expect(shows(answer)).toBe(true)
  }
  expect(screen.queryByRole('checkbox')).toBeNull()

  await press('Show the worked solution')
  for (const line of [...solution, ...mistakes]) expect(shows(line)).toBe(true)
  await userEvent.click(screen.getByRole('checkbox'))
  expect(app.toggleDone.mock.calls).toEqual([[ID]])
})

test('an answer survives a reload, belongs to one case, and another student never sees it', async () => {
  await open()
  await userEvent.type(await box(), 'Head office stays')
  cleanup()

  await open()
  expect((await box()).value).toBe('Head office stays')
  cleanup()

  await open('/practice/case/pc-chai-on-campus')
  expect((await box()).value).toBe('')
  cleanup()

  app.profile = { rollNo: 'ZZ24B102' }
  await open()
  expect((await box()).value).toBe('')
})

test('a finished case can be unticked without going through it again', async () => {
  app.done = [ID]
  await open()
  expect(shows(solution[0])).toBe(false)
  await userEvent.click(screen.getByRole('checkbox', { checked: true }))
  expect(app.toggleDone.mock.calls).toEqual([[ID]])
})

test('the list filters by kind, difficulty and done', async () => {
  app.done = ['pc-hostel-laundry', ID]
  const titles = () => screen.getAllByRole('row').slice(1).map((row) => row.querySelector('a')?.textContent)

  await open('/practice?type=cases&topic=Product&status=solved')
  expect(titles()).toEqual(['Sunday at the hostel laundry'])
  cleanup()

  await open('/practice?type=cases&topic=Business&difficulty=Easy&status=unsolved')
  expect(titles()).toEqual(['Cycles on campus: per ride or a pass?'])
})

test('every case has its text, and its tick is saved as study material, not as a solved problem', async () => {
  expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length)
  for (const { id, kind } of CASES) {
    expect(id).toMatch(/^pc-/)
    expect(doneKind(id)).toBe('resource')
    const text = (await caseTexts(kind))[id]
    expect(text.followUps.length, id).toBeGreaterThan(0)
    for (const { head, rows } of text.tables ?? []) {
      expect(new Set([head ?? rows[0], ...rows].map((row) => row.length)).size, id).toBe(1)
    }
  }
})
