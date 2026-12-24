import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import type { ExamPaper, ExamResult, ExamSubmission, StartedExam } from '@shared/contracts/exams'
import { createTestApp } from '../../../test/helpers'
import { challengeResults, challenges, users } from '../../db/schema'

// Enough computer science and finance questions, one probability question too few, and nothing else.
vi.mock('./files', () => {
  const section = (name: string, count: number) =>
    Array.from({ length: count }, (_, i) => ({
      id: `${name}-${i}`,
      topic: 'Test',
      difficulty: ['easy', 'medium', 'hard'][i % 3],
      text: `${name} question ${i}`,
      ...(i % 2 && { code: `print(${i})` }),
      options: [`right ${i}`, `wrong ${i}a`, `wrong ${i}b`, `wrong ${i}c`],
      answer: 0,
      explain: `because ${i}`,
    }))
  return {
    questionFiles: {
      cs: section('cs', 60),
      probability: section('probability', 14),
      finance: section('finance', 30),
      aptitude: section('aptitude', 30),
      reasoning: section('reasoning', 4),
      consulting: [],
      mechanical: [],
      ml: [],
      verbal: [],
    },
  }
})

let t: Awaited<ReturnType<typeof createTestApp>>
type Student = { id: string; send: ReturnType<typeof t.as> }
let asha: Student
let bala: Student
let chen: Student

async function student(roll: string): Promise<Student> {
  const send = t.as(roll)
  await send('GET', '/api/friends')
  const [row] = await t.db.select().from(users).where(eq(users.rollNo, roll.toUpperCase()))
  return { id: row.id, send }
}

beforeAll(async () => {
  t = await createTestApp()
  asha = await student('cs23b001')
  bala = await student('ee23b002')
  chen = await student('me23b003')
})
afterAll(() => t.close())
beforeEach(async () => {
  await t.db.delete(challenges)
})

async function start(who: Student, paper = 'e1', challengeId?: string): Promise<StartedExam> {
  const { status, body } = await who.send('POST', `/api/exams/${paper}/start`, { challengeId })
  expect(status).toBe(200)
  return body
}

/** Answers the first `right` questions correctly and leaves the rest blank. */
const answersFor = (paper: StartedExam, right: number) =>
  paper.questions.map((q, i) => (i < right ? q.options.findIndex((o) => o.startsWith('right')) : null))

const submission = ({ seed, version, ...paper }: StartedExam, right: number, challengeId?: string): ExamSubmission => ({
  seed,
  version,
  answers: answersFor({ seed, version, ...paper }, right),
  durationSecs: 600,
  challengeId,
})

async function challenge(values: Partial<typeof challenges.$inferInsert> = {}) {
  const [{ id }] = await t.db
    .insert(challenges)
    .values({
      challengerId: asha.id,
      opponentId: bala.id,
      examId: 'e1',
      status: 'accepted',
      startsAt: new Date(Date.now() - 60_000),
      ...values,
    })
    .returning()
  return id
}

test('a paper whose section is too small is hidden and cannot be started', async () => {
  const { body } = await asha.send('GET', '/api/exams')
  expect(body.map((p: ExamPaper) => [p.id, p.questionCount])).toEqual([['e1', 20], ['e2', 80]])
  expect((await asha.send('POST', '/api/exams/e3/start', {})).status).toBe(404)
})

test('starting a paper sends no answer, explanation or question id', async () => {
  const paper = await start(asha)
  expect(paper.questions).toHaveLength(20)
  expect(new Set(paper.questions.map((q) => q.text)).size).toBe(20)
  expect(paper.questions.some((q) => q.code)).toBe(true)
  for (const q of paper.questions) {
    expect(Object.keys(q).filter((key) => key !== 'code')).toEqual(['text', 'options'])
  }
  expect(JSON.stringify(paper)).not.toContain('because')
})

test('the right answer moves around', async () => {
  const places = answersFor(await start(asha), 20)
  expect(new Set(places).size).toBeGreaterThan(1)
})

test('submitting marks the paper that was started and explains every question', async () => {
  const paper = await start(asha)
  const { status, body } = await asha.send('POST', '/api/exams/e1/submit', submission(paper, 7))
  expect(status).toBe(200)
  const result = body as ExamResult
  expect(result).toMatchObject({ score: 7, total: 20, durationSecs: 600, challenge: null })
  expect(result.review.map(({ text, code, options }) => ({ text, code, options }))).toEqual(paper.questions)
  for (const [i, q] of result.review.entries()) {
    expect(q.options[q.answer]).toMatch(/^right/)
    expect(q.explain).toMatch(/^because/)
    expect(q.picked).toBe(i < 7 ? q.answer : null)
  }
})

test('each attempt draws different questions', async () => {
  const [one, two] = [await start(asha), await start(asha)]
  expect(one.seed).not.toBe(two.seed)
  expect(one.questions).not.toEqual(two.questions)
})

test('a paper whose questions have changed is refused, not marked', async () => {
  const paper = submission(await start(asha), 5)
  const { status, body } = await asha.send('POST', '/api/exams/e1/submit', { ...paper, seed: randomUUID() })
  expect(status).toBe(409)
  expect(body.error.message).toMatch(/questions changed/)
  expect(body.review).toBeUndefined()
})

test('bad submissions are refused', async () => {
  const paper = submission(await start(asha), 5)
  const send = (change: object) => asha.send('POST', '/api/exams/e1/submit', { ...paper, ...change })
  expect((await send({ answers: paper.answers.slice(1) })).status).toBe(400)
  expect((await send({ answers: paper.answers.with(0, 4) })).status).toBe(400)
  expect((await send({ durationSecs: 30 * 60 + 1 })).status).toBe(400)
  expect((await send({ seed: 'mine' })).status).toBe(400)
})

test('both students in a challenge get the same paper, and the server saves its own scores', async () => {
  const id = await challenge()
  const [hers, his] = [await start(asha, 'e1', id), await start(bala, 'e1', id)]
  expect(his).toEqual(hers)

  const first = await asha.send('POST', '/api/exams/e1/submit', { ...submission(hers, 9, id), score: 20 })
  expect(first.body).toMatchObject({ score: 9, challenge: { status: 'accepted', mine: { score: 9 }, theirs: null } })
  const second = await bala.send('POST', '/api/exams/e1/submit', submission(his, 12, id))
  expect(second.body.challenge).toMatchObject({ status: 'finished', mine: { score: 12 }, theirs: { score: 9 } })
})

test('a second submit is refused without the answers, and the first score stays', async () => {
  const id = await challenge()
  const paper = await start(asha, 'e1', id)
  const url = '/api/exams/e1/submit'
  expect((await asha.send('POST', url, submission(paper, 3, id))).status).toBe(200)

  const again = await asha.send('POST', url, submission(paper, 20, id))
  expect(again.status).toBe(409)
  expect(JSON.stringify(again.body)).not.toContain('because')
  expect((await asha.send('POST', '/api/exams/e1/start', { challengeId: id })).status).toBe(409)
  expect(await t.db.select().from(challengeResults)).toMatchObject([{ userId: asha.id, score: 3 }])

  // The same submission again is a retry after a lost reply, so it gets the result it missed.
  expect((await asha.send('POST', url, submission(paper, 3, id))).body.score).toBe(3)
  expect(await t.db.select().from(challengeResults)).toHaveLength(1)
})

test('a third student can neither start nor submit a challenge', async () => {
  const id = await challenge()
  const paper = await start(asha, 'e1', id)
  expect((await chen.send('POST', '/api/exams/e1/start', { challengeId: id })).status).toBe(404)
  expect((await chen.send('POST', '/api/exams/e1/submit', submission(paper, 20, id))).status).toBe(404)
  expect(await t.db.select().from(challengeResults)).toEqual([])
})

test.each([
  ['before it is accepted', { status: 'pending' as const }],
  ['after it is declined', { status: 'declined' as const }],
  ['before the start time', { startsAt: new Date(Date.now() + 60_000) }],
  ['long after the start time', { startsAt: new Date(Date.now() - 28 * 3_600_000) }],
])('a challenge paper stays closed %s', async (_, values) => {
  const open = submission(await start(asha, 'e1', await challenge()), 5)
  const challengeId = await challenge(values)
  expect((await asha.send('POST', '/api/exams/e1/start', { challengeId })).status).toBe(409)
  const { status, body } = await asha.send('POST', '/api/exams/e1/submit', { ...open, challengeId })
  expect(status).toBe(409)
  expect(body.review).toBeUndefined()
})

test('a paper started just before the challenge closes can still be handed in', async () => {
  const id = await challenge({ startsAt: new Date(Date.now() - 23.9 * 3_600_000) })
  const paper = await start(asha, 'e1', id)
  await t.db.update(challenges).set({ startsAt: new Date(Date.now() - 24.4 * 3_600_000) })

  const { status, body } = await asha.send('POST', '/api/exams/e1/submit', submission(paper, 5, id))
  expect(status).toBe(200)
  expect(body).toMatchObject({ score: 5, challenge: { mine: { score: 5 } } })
  expect((await bala.send('POST', '/api/exams/e1/start', { challengeId: id })).status).toBe(409)
})

test('the same challenge id in capitals brings up the same paper', async () => {
  const id = await challenge()
  expect(await start(asha, 'e1', id.toUpperCase())).toEqual(await start(asha, 'e1', id))
})

test('a challenge cannot be taken on another paper', async () => {
  const challengeId = await challenge()
  expect((await asha.send('POST', '/api/exams/e2/start', { challengeId })).status).toBe(400)
})

test('using a challenge id as a solo seed does not open its paper', async () => {
  const id = await challenge()
  const paper = await start(asha, 'e1', id)
  const solo = await chen.send('POST', '/api/exams/e1/submit', submission({ ...paper, seed: id }, 0))
  expect(solo.status).toBe(409)
})

test('a student cannot send their own score for a paper the server marks', async () => {
  const id = await challenge()
  const problems = [{ problemId: 'p1', title: 'Pair Sum', submitted: { lang: 'python', code: 'pass' }, passed: 20, total: 20 }]
  const round = { id, paperId: 'e1', title: 'CS fundamentals', role: 'sde', minutes: 30, durationSecs: 60, problems }
  for (const inChallenge of [true, false]) {
    expect((await asha.send('POST', '/api/attempts', { ...round, inChallenge })).status).toBe(400)
  }
  expect(await t.db.select().from(challengeResults)).toEqual([])
})
