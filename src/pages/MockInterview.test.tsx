import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { InterviewEvent, InterviewReview } from '@shared/contracts/interviews'
import { PROJECT_QUESTIONS } from '@/data/projectQuestions'
import { useOnClock } from '@/lib/onClock'
import { hasUnsaved } from '@/lib/unsaved'
import MockInterview from './MockInterview'

const app = { profile: { id: 'u1', rollNo: 'ZZ24B1', targetRoles: ['aiml'] }, logActivity: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))
vi.mock('@/lib/auth', () => ({ restore: async () => true }))

const ALL = Object.values(PROJECT_QUESTIONS).flat()
const OPENING = 'Pick the project you are proudest of. Why did you choose that architecture over the obvious baseline?'

const review: InterviewReview = {
  standing: 'You named a baseline but never measured it.',
  questions: [
    {
      question: 1,
      text: OPENING,
      state: 'needs work',
      problems: [
        { quote: 'it was better', wrong: 'Better by how much?', why: 'A claim without a number is a guess.', fix: 'Give both scores on the same data.' },
        { quote: null, wrong: 'You never said what the baseline was.', why: 'It decides what counts as better.', fix: 'Name it first.' },
      ],
      goodAnswer: 'The baseline, both scores and what the difference cost.',
    },
  ],
  works: [],
  next: 'Write down a baseline score for each project on your resume.',
}

/** What the server was sent, and what it answers. A turn stays open until the test ends it. */
let sent: { path: string; body: unknown }[]
let status: { on: boolean; interviewsLeftToday: number }
let reply: ReadableStreamDefaultController<string>
let answers: Record<string, () => Response>
/** Never the same id twice, as on the server. */
let made = 0

const refusal = (code: string, message: string, http = 503) => Response.json({ error: { code, message } }, { status: http })

beforeEach(() => {
  sent = []
  status = { on: true, interviewsLeftToday: 2 }
  answers = {}
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const path = url.replace('/api/interviews', '')
    if (init.method === 'GET') return Response.json(status)
    sent.push({ path, body: JSON.parse(String(init.body)) })
    const step = path.split('/')[2] ?? 'start'
    if (answers[step]) return answers[step]()
    if (step === 'start') return Response.json({ interviewId: `iv-${++made}`, opening: OPENING, questions: 2 })
    if (step === 'hint') return Response.json({ hint: 'What would the simplest model have scored?' })
    if (step === 'review') return Response.json(review)
    return new Response(new ReadableStream<string>({ start: (c) => void (reply = c) }).pipeThrough(new TextEncoderStream()))
  })
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  app.profile.rollNo = 'ZZ24B1'
  app.logActivity.mockClear()
  vi.unstubAllGlobals()
})

const open = (search = '') =>
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: '/mock-interview', element: <MockInterview /> }], { initialEntries: [`/mock-interview${search}`] })}
    />,
  )
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const follow = async (name: string | RegExp) => userEvent.click(await screen.findByRole('link', { name }))
const heading = () => screen.getAllByRole('heading', { level: 2 })[0].textContent!
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox')
const say = (...events: InterviewEvent[]) =>
  act(async () => {
    for (const event of events) reply.enqueue(`${JSON.stringify(event)}\n`)
  })
const holdsChallenges = () => renderHook(useOnClock).result.current
const turns = () => sent.filter(({ path }) => path.endsWith('/turns'))

async function begin() {
  await follow('Open Model choice and serving')
  await press('Start interview')
  await screen.findByRole('textbox')
}
async function send(text: string) {
  const before = turns().length
  await userEvent.type(box(), text)
  await press('Send answer')
  await waitFor(() => expect(turns()).toHaveLength(before + 1))
}

test('before the start it says who reads the answers and how many interviews are left, and starting sends only the round', async () => {
  open()
  await follow('Open Model choice and serving')
  await screen.findByText(/2 interviews left today/)
  screen.getByText(/The interviewer is Claude, an AI model made by Anthropic/)
  await press('Start interview')
  await screen.findByRole('textbox')
  expect(heading()).toBe(OPENING)
  expect(sent).toEqual([{ path: '', body: { roundId: 'a-proj', role: 'aiml' } }])
})

test('the next question appears as it is said, and the answer before it goes with the next one', async () => {
  open()
  await begin()
  await send('I used a CNN, it was better')
  expect(box().readOnly).toBe(true)
  await say({ type: 'text', text: 'Better ' }, { type: 'text', text: 'by how much?' })
  expect(heading()).toBe('Better by how much?')
  expect(box().value).toBe('')
  await say({ type: 'done', next: { question: 1, followUp: 1 } })
  screen.getByText('Question 1 of 2, follow-up')
  expect(document.activeElement).toBe(box())

  await send('Two points')
  expect(turns()[1].body).toEqual({
    exchanges: [
      { asked: OPENING, hint: null, answer: 'I used a CNN, it was better' },
      { asked: 'Better by how much?', hint: null, answer: 'Two points' },
    ],
  })
})

test('a reply that breaks off is dropped, the answer is back in the box and can be sent again', async () => {
  open()
  await begin()
  await send('My answer')
  await say({ type: 'text', text: 'And why' }, { type: 'failed', code: 'interview_halfway', message: 'The reply broke off.' })
  expect(heading()).toBe(OPENING)
  expect(box().value).toBe('My answer')
  await press('Send again')
  await waitFor(() => expect(turns()).toHaveLength(2))
  expect(turns()[1].body).toEqual(turns()[0].body)
  // Now the connection drops without a word from the server.
  await act(async () => reply.close())
  await screen.findByText(/The connection dropped before the interviewer replied/)
  expect(box().value).toBe('My answer')
})

test('once the interview goes on in another tab, a failure here is gone', async () => {
  open()
  await begin()
  await send('My answer')
  await say({ type: 'failed', code: 'interview_in_progress', message: 'Still being read.' })
  await screen.findByText('Still being read.')
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'ipd.interviews.ZZ24B1' })))
  expect(screen.queryByText('Still being read.')).toBeNull()
})

test('without credits it offers the fixed questions, and keeps the answer', async () => {
  answers.turns = () => refusal('interview_spent', 'The credits are used up.')
  open()
  await begin()
  await send('My answer')
  await screen.findByText('The credits are used up.')
  expect(box().value).toBe('My answer')
  await follow('Use the fixed questions')
  screen.getByRole('button', { name: 'Next question' })
})

test('when interviews close in the middle of one, the page says so, keeps every word and offers nothing that would fail', async () => {
  answers.turns = answers.review = () => refusal('interview_closed', 'Mock interviews are closed.', 403)
  open()
  await begin()
  await send('My answer')
  await screen.findByText('Mock interviews are closed.')
  expect(box().value).toBe('My answer')
  expect(screen.queryByRole('button', { name: 'Send again' })).toBeNull()

  delete answers.turns
  await userEvent.type(box(), ' again')
  await userEvent.keyboard('{Control>}{Enter}{/Control}')
  await waitFor(() => expect(turns()).toHaveLength(2))
  await say({ type: 'text', text: 'That’s all.' }, { type: 'done', next: null })
  await screen.findByText(/Mock interviews are closed\./)
  screen.getByText('My answer again')
  expect(screen.queryByRole('button', { name: 'Get my review' })).toBeNull()
})

test('a hint stands under the box, goes with the answer and can be had once', async () => {
  open()
  await begin()
  await press('Give me a hint')
  await screen.findByText('What would the simplest model have scored?')
  expect(screen.queryByRole('button', { name: 'Give me a hint' })).toBeNull()
  await send('Forty')
  expect(turns()[0].body).toEqual({ exchanges: [{ asked: OPENING, hint: 'What would the simplest model have scored?', answer: 'Forty' }] })
})

test('a reload in the middle loses nothing, and another student on this laptop sees none of it', async () => {
  open()
  await begin()
  await send('First answer')
  await say({ type: 'text', text: 'Why?' }, { type: 'done', next: { question: 1, followUp: 1 } })
  await userEvent.type(box(), 'Half of')
  cleanup()

  open()
  screen.getByText('Under way, at question 1 of 2')
  await follow('Continue Model choice and serving')
  expect(heading()).toBe('Why?')
  screen.getByText('First answer')
  expect(box().value).toBe('Half of')
  cleanup()

  app.profile.rollNo = 'ZZ24B2'
  open(`?interview=iv-${made}`)
  await screen.findByText('This interview isn’t in this browser')
  expect(screen.queryByText('First answer')).toBeNull()
})

test('the round ends with a review: the problem, the student’s words and the fix, found again from the list', async () => {
  open()
  await begin()
  await send('I used a CNN, it was better')
  await say({ type: 'text', text: 'That’s all.' }, { type: 'done', next: null })
  await screen.findByText(review.standing)
  expect(app.logActivity.mock.calls).toEqual([['mock-interview']])
  const [first, second] = within(screen.getByRole('list', { name: 'Problems, worst first' })).getAllByRole('listitem')
  for (const text of ['it was better', 'Better by how much?', 'Give both scores on the same data.']) within(first).getByText(text, { exact: false })
  within(second).getByText('Missing from your answer')
  expect(screen.queryByText('You said more after this.')).toBeNull()
  screen.getByText('Needs work')
  screen.getByText(/You ended before the last question/)

  await follow('Mock interviews')
  await follow('Model choice and serving')
  screen.getByText(review.standing)
  expect(sent.filter(({ path }) => path.endsWith('/review'))).toHaveLength(1)
})

test('the review of a good answer keeps its problem small, and says when the student went on after the words it quotes', async () => {
  const [{ problems, ...question }] = review.questions
  answers.review = () => Response.json({ ...review, questions: [{ ...question, state: 'good', problems: [problems[0]] }] })
  open()
  await begin()
  await send('I used a CNN, it was better')
  await say({ type: 'text', text: 'By how much?' }, { type: 'done', next: { question: 1, followUp: 1 } })
  await send('91 against 84')
  await say({ type: 'text', text: 'That’s all.' }, { type: 'done', next: null })
  await screen.findByText('Good, with one small point')
  screen.getByText('Give both scores on the same data.')
  expect(screen.queryByText(/A claim without a number/)).toBeNull()
  screen.getByText('You said more after this.')
})

test('ending early asks first, and a review that fails can be asked for again', async () => {
  answers.review = () => refusal('interview_busy', 'The interviewer is busy.')
  open()
  await begin()
  await send('Only answer')
  await say({ type: 'text', text: 'Why?' }, { type: 'done', next: { question: 1, followUp: 1 } })
  await userEvent.type(box(), 'Not sent')
  await press('End interview')
  within(screen.getByRole('dialog')).getByText(/What is in the box now isn’t sent/)
  await press('End and get my review')
  await screen.findByText(/The interviewer is busy\./)
  screen.getByText('Only answer')
  delete answers.review
  await press('Get my review')
  await screen.findByText(review.standing)
  // Only the whole round counts toward the day.
  expect(app.logActivity).not.toHaveBeenCalled()
})

test('challenges wait during an interview and while its review is written, not while it is read', async () => {
  let finish = () => {}
  answers.review = () => new Response(new ReadableStream({ start: (c) => void (finish = () => (c.enqueue(new TextEncoder().encode(JSON.stringify(review))), c.close())) }))
  open()
  await begin()
  expect(holdsChallenges()).toBe(true)
  await send('Only answer')
  await say({ type: 'text', text: 'Why?' }, { type: 'done', next: { question: 1, followUp: 1 } })
  await follow('Mock interviews')
  expect(holdsChallenges()).toBe(false)
  await follow('Continue Model choice and serving')
  await press('End interview')
  await press('End and get my review')
  await screen.findByText('The interviewer is writing your review')
  expect(holdsChallenges()).toBe(true)
  await act(async () => finish())
  await screen.findByText(review.standing)
  expect(holdsChallenges()).toBe(false)
})

test('ending without an answer leaves nothing behind', async () => {
  open()
  await begin()
  await press('End interview')
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'End interview' }))
  await screen.findByRole('link', { name: 'Open Model choice and serving' })
  expect(sent).toHaveLength(1)
})

test('when time is up the student can still answer', async () => {
  open()
  await begin()
  cleanup()
  const saved = JSON.parse(localStorage.getItem('ipd.interviews.ZZ24B1')!)
  saved[0].startedAt -= 41 * 60_000
  localStorage.setItem('ipd.interviews.ZZ24B1', JSON.stringify(saved))
  open(`?interview=iv-${made}`)
  screen.getByText(/Time is up, and a real interviewer would stop here/)
  await send('A late answer')
})

test('says plainly when there is no interviewer or none left today, and offers the fixed questions', async () => {
  status = { on: false, interviewsLeftToday: 2 }
  open('?round=a-proj')
  await screen.findByRole('heading', { name: 'The interviewer isn’t switched on' })
  cleanup()
  status = { on: true, interviewsLeftToday: 0 }
  open('?round=a-proj')
  await screen.findByRole('heading', { name: 'You’ve used today’s interviews' })
  expect(screen.queryByRole('button', { name: 'Start interview' })).toBeNull()
  await follow('Use the fixed questions')
  expect(heading()).toBe(OPENING)
})

// The rounds without an interviewer.
const asked = () => ALL.find((x) => x.q === heading())!
const answer = async (text: string) => {
  await userEvent.type(screen.getByRole('textbox'), text)
  await press(/^(Next question|Finish round)$/)
}
async function startFixed(name: string) {
  await follow(`Open ${name}`)
  await follow('Use the fixed questions')
}

/** Answers the whole round and returns the questions it asked. */
async function finishRound() {
  const seen = []
  for (let n = 1; n <= 5; n++) {
    const question = asked()
    seen.push(question)
    await answer(`Answer ${n}`)
    expect(heading()).toBe(question.followUp)
    await answer(`Follow-up ${n}`)
  }
  return seen
}

test('asks each follow-up after its question, then shows what a good answer contains beside each answer', async () => {
  // Brings a clipboard, which the tests' browser lacks.
  userEvent.setup()
  open()
  await startFixed('Your projects')
  const seen = await finishRound()

  screen.getByRole('heading', { name: 'Round finished' })
  expect(screen.getByText(/Nobody marks this\./)).toBeTruthy()
  for (const [i, { q, followUp, listeningFor }] of seen.entries()) {
    const block = within(screen.getByText(q).closest<HTMLElement>('.grid')!)
    for (const text of [`Answer ${i + 1}`, followUp, `Follow-up ${i + 1}`, listeningFor]) block.getByText(text)
  }
  expect(app.logActivity.mock.calls).toEqual([['mock-interview']])
  // Accepting a challenge here must not throw the only copy of the answers away.
  expect(hasUnsaved()).toBe(true)
  expect(holdsChallenges()).toBe(true)
  await press('Copy answers')
  expect(hasUnsaved()).toBe(false)
  expect(holdsChallenges()).toBe(false)

  await follow('Choose another round')
  await startFixed('Your projects')
  const again = await finishRound()
  expect(again.filter((q) => seen.includes(q))).toEqual([])
})

test('shows what a good answer contains only when asked, and hides it again for the next question', async () => {
  open()
  await startFixed('Your projects')
  const { listeningFor } = asked()
  expect(screen.queryByText(listeningFor)).toBeNull()
  await press('Show what to cover')
  screen.getByText(listeningFor)
  await answer('Mine')
  expect(screen.queryByText(listeningFor)).toBeNull()
  // The follow-up has no notes of its own.
  expect(screen.queryByRole('button', { name: /what to cover/ })).toBeNull()
})

test('a question that doesn’t fit can be swapped, but not once something is written', async () => {
  open()
  await startFixed('Your projects')
  const before = heading()
  await press('Ask something else')
  expect(heading()).not.toBe(before)
  await userEvent.type(screen.getByRole('textbox'), 'Half an answer')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Ask something else' }).disabled).toBe(true)
})

test('a page that reloads has the same questions and answers, and what was half written', async () => {
  const { unmount } = open()
  await startFixed('Your projects')
  await answer('The first answer')
  await userEvent.type(screen.getByRole('textbox'), 'Half an answer')
  const before = heading()
  unmount()

  open('?round=projects&fixed=1')
  expect(heading()).toBe(before)
  screen.getByText('Question 1 of 5, follow-up')
  screen.getByText('The first answer')
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('Half an answer')

  await follow('Mock interviews')
  await press('Leave')
  await startFixed('Your projects')
  screen.getByText('Question 1 of 5')
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('')
})

test('leaving with something written asks first', async () => {
  open()
  await startFixed('Your projects')
  await answer('Half an answer')
  await follow('Mock interviews')
  within(screen.getByRole('dialog')).getByText('Your answers will be lost.')
  await press('Stay')
  screen.getByText('Half an answer')
})

test('the other rounds ask the same questions, with nothing to compare against', async () => {
  open()
  await startFixed('Model choice and serving')
  expect(heading()).toBe(OPENING)
  expect(screen.queryByRole('button', { name: 'Ask something else' })).toBeNull()
  for (const text of ['One', 'Two', 'Three']) await answer(text)
  screen.getByRole('heading', { name: 'Round finished' })
  expect(screen.queryByText('What a good answer contains')).toBeNull()
})

test('mental maths has no interviewer, and its sums are marked', async () => {
  open('?round=q-mental')
  for (const text of ['2,961', '440', 'fifty']) await answer(text)
  screen.getByText(/1 of 3 right/)
  screen.getByText('Right')
  screen.getByText('Wrong, it’s 441')
  screen.getByText('Wrong, it’s 53')
  expect(sent).toEqual([])
})

test('the questions can be read by group without starting a round', async () => {
  open()
  await userEvent.click(screen.getByRole('tab', { name: 'Project questions' }))
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').length - 1
  expect(rows()).toBe(PROJECT_QUESTIONS.any.length)
  await follow(/^Research/)
  expect(rows()).toBe(PROJECT_QUESTIONS.research.length)
  screen.getByText(PROJECT_QUESTIONS.research[0].listeningFor)
})
