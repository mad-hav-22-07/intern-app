import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { CaseFeedback } from '@shared/contracts/feedback'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CASES, caseTexts } from '@/data/cases'
import { doneKind } from '@/lib/browserProgress'
import { useOnClock } from '@/lib/onClock'
import PracticeCase from './PracticeCase'

const student = { id: 'asha', rollNo: 'ZZ24B101', targetRoles: ['consult'] }
const app = { profile: student, done: [] as string[], toggleDone: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

const ID = 'pc-loss-making-centre'
const { followUps, solution, mistakes } = (await caseTexts('Business'))[ID]

const reply = (status: number, body: unknown) => Response.json(body, { status })
/** What the server says to a check, and whether checking is on. */
let answerTo: (sent: { caseId: string; answer: string; solutionOpened: boolean }) => Response | Promise<Response>
let status: { on: boolean; checksLeftToday: number }
const sent: unknown[] = []

// jsdom can't scroll.
Element.prototype.scrollIntoView = () => {}

beforeEach(() => {
  status = { on: true, checksLeftToday: 10 }
  sent.length = 0
  vi.stubGlobal('fetch', async (_url: string, { method, body }: RequestInit) => {
    if (method === 'GET') return reply(200, status)
    sent.push(JSON.parse(String(body)))
    return answerTo(JSON.parse(String(body)))
  })
  localStorage.clear()
  app.profile = student
  app.done = []
  app.toggleDone.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = (path = `/practice/case/${ID}`) =>
  act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Suspense>
          <Routes>
            <Route path="/practice/case/:caseId" element={<PracticeCase />} />
          </Routes>
        </Suspense>
      </MemoryRouter>,
    )
  })
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const shows = (text: string | RegExp) => screen.queryByText(text) !== null
const says = (text: string | RegExp) => screen.findByText(text)
const box = () => screen.findByLabelText<HTMLTextAreaElement>('Your answer')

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

  app.profile = { ...student, id: 'bala', rollNo: 'ZZ24B102' }
  await open()
  expect((await box()).value).toBe('')
})

test('the box for marking an answer shows only once marking is on, and only on a case that can be marked', async () => {
  const marking = { on: false, caseIds: ['pc-chai-on-campus'], marksLeftToday: 10 }
  vi.stubGlobal('fetch', async (url: string) => reply(200, url.endsWith('/marking') ? marking : status))
  const canMark = () => screen.queryByRole('button', { name: 'Mark my answer' }) !== null

  await open('/practice/case/pc-chai-on-campus')
  await box()
  expect(canMark()).toBe(false)
  cleanup()

  marking.on = true
  await open('/practice/case/pc-chai-on-campus')
  await screen.findByRole('button', { name: 'Mark my answer' })
  cleanup()

  await open()
  await box()
  expect(canMark()).toBe(false)
})

test('a finished case can be unticked without going through it again', async () => {
  app.done = [ID]
  await open()
  expect(shows(solution[0])).toBe(false)
  await userEvent.click(screen.getByRole('checkbox', { checked: true }))
  expect(app.toggleDone.mock.calls).toEqual([[ID]])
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

const FEEDBACK: CaseFeedback = {
  standing: 'You find the right cost and then forget what it does to the total.',
  parts: [
    { id: 'approach', label: 'What decides it', state: 'good' },
    { id: 'figures', label: 'Use of the figures', state: 'needs work' },
    { id: 'sums', label: 'Sums', state: 'good' },
    { id: 'recommendation', label: 'Recommendation', state: 'good' },
    { id: 'risks', label: 'Risks', state: 'missing' },
  ],
  problems: [
    { part: 'figures', quote: 'C loses 3 lakh', wrong: 'Most of that is head office cost.', why: 'It stays either way.', fix: 'Take it out first.', sum: '40 lakh − 37 lakh = 3 lakh' },
    { part: 'risks', quote: null, wrong: 'Nothing would change your mind.', why: 'They ask this next.', fix: 'Name one figure.', sum: null },
  ],
  works: [],
  next: 'Ask which costs go away before you add any.',
}
const ANSWER = 'Head office stays. C loses 3 lakh, so closing it only moves the cost to A and B.'
/** Each check test has its own student, because a check outlives the page. */
const as = (rollNo: string) => (app.profile = { ...student, rollNo })
const write = async (text: string) => {
  const answer = await box()
  await userEvent.clear(answer)
  await userEvent.click(answer)
  await userEvent.paste(text)
}
const problems = () => screen.getByRole('list', { name: 'Problems, worst first' }).textContent

test('nothing, or next to nothing, is never sent, and the page says what to do', async () => {
  as('ZZ24B110')
  await open()
  await userEvent.click(await screen.findByRole('button', { name: 'Check my answer' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Nothing is written yet')
  expect(document.activeElement).toBe(await box())
  await write('close it')
  expect(screen.queryByRole('alert')).toBeNull()
  await press('Check my answer')
  expect((await screen.findByRole('alert')).textContent).toContain('too short to check')
  await write('a sum '.repeat(1100))
  await press('Check my answer')
  expect((await screen.findByRole('alert')).textContent).toContain('6,599 characters, and we can check up to 6,000')
  expect(sent).toEqual([])
})

test('a check is sent once, and its feedback survives a reload but is never another student’s', async () => {
  as('ZZ24B111')
  let finish = () => {}
  answerTo = () => new Promise((done) => (finish = () => done(reply(200, { feedback: FEEDBACK, checksLeftToday: 9 }))))
  await open()
  expect((await says(/Saved only in this browser/)).textContent).toContain('sends it to Claude')
  await write(ANSWER)
  await press('Check my answer')
  await press('Checking')
  // Going elsewhere on the site while it is being checked loses nothing.
  cleanup()
  await open()
  expect(await says(/half a minute/)).toBeTruthy()
  // A challenge waits until the feedback is here.
  const { result: held } = renderHook(useOnClock)
  expect(held.current).toBe(true)
  await act(async () => finish())
  expect(held.current).toBe(false)
  expect(sent).toEqual([{ caseId: ID, answer: ANSWER, solutionOpened: false }])

  await userEvent.click(await screen.findByRole('button', { name: 'Read the feedback' }))
  expect(document.activeElement?.textContent).toBe('Feedback on your answer')
  expect(problems()).toContain('Missing from your answer')
  await press('“C loses 3 lakh”, find it in your answer')
  const { selectionStart, selectionEnd } = await box()
  expect(ANSWER.slice(selectionStart, selectionEnd)).toBe('C loses 3 lakh')

  cleanup()
  await open()
  expect(problems()).toContain('Most of that is head office cost.')
  cleanup()
  as('ZZ24B112')
  await open()
  expect(shows(FEEDBACK.standing)).toBe(false)
})

test('changing the answer keeps the feedback, says it is about the old one, and allows another check', async () => {
  as('ZZ24B113')
  answerTo = () => reply(200, { feedback: { ...FEEDBACK, problems: [] }, checksLeftToday: 8 })
  localStorage.setItem(`ipd.draft.ZZ24B113.${ID}`, ANSWER)
  localStorage.setItem(`ipd.feedback.ZZ24B113.${ID}`, JSON.stringify({ answer: ANSWER, feedback: FEEDBACK }))
  await open()
  expect(screen.queryByText(/changed your answer since/)).toBeNull()
  await write('Closing C makes the company worse off by 3 lakh, because head office stays.')
  expect(await says(/changed your answer since/)).toBeTruthy()
  expect(problems()).toContain('C loses 3 lakh')
  expect(screen.queryByRole('button', { name: /find it in your answer/ })).toBeNull()

  await userEvent.click(await screen.findByRole('button', { name: 'Check my answer again' }))
  expect(await says('Claude found no problem to point out.')).toBeTruthy()
  expect(screen.queryByText(/changed your answer since/)).toBeNull()
})

test('a failed check says why, and offers another try only if that can help', async () => {
  as('ZZ24B114')
  answerTo = () => reply(503, { error: { code: 'feedback_slow', message: 'The check took too long.' } })
  localStorage.setItem(`ipd.draft.ZZ24B114.${ID}`, ANSWER)
  await open()
  await userEvent.click(await screen.findByRole('button', { name: 'Check my answer' }))
  expect((await screen.findByRole('alert')).textContent).toBe('The check took too long.')

  answerTo = () => reply(503, { error: { code: 'feedback_spent', message: 'The credits are used up.' } })
  await press('Check my answer')
  expect(await says('The credits are used up.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Check my answer' })).toBeNull()
})

test('once today’s checks are used up it says when more come, also if another tab used them', async () => {
  as('ZZ24B115')
  localStorage.setItem(`ipd.draft.ZZ24B115.${ID}`, ANSWER)
  answerTo = () => {
    status = { on: true, checksLeftToday: 0 }
    return reply(429, { error: { code: 'daily_limit', message: 'All checked.' } })
  }
  await open()
  await userEvent.click(await screen.findByRole('button', { name: 'Check my answer' }))
  expect(await says(/You get more after midnight/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Check my answer' })).toBeNull()
})

test('without a key the page says so and offers no check', async () => {
  as('ZZ24B116')
  status = { on: false, checksLeftToday: 0 }
  await open()
  expect(await says(/isn’t switched on yet, so yours isn’t sent to us/)).toBeTruthy()
  expect(shows(/after midnight/)).toBe(false)
  expect(screen.queryByRole('button', { name: 'Check my answer' })).toBeNull()
  expect(screen.getByRole('button', { name: /^Open question 1/ })).toBeTruthy()
})

test('feedback saved in a shape that is no longer used is left out', async () => {
  as('ZZ24B117')
  localStorage.setItem(`ipd.feedback.ZZ24B117.${ID}`, JSON.stringify({ answer: ANSWER, feedback: { score: 7 } }))
  await open()
  expect(await box()).toBeTruthy()
  expect(shows('Feedback on your answer')).toBe(false)
})
