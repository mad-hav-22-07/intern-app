import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { MAX_ATTEMPTS, MAX_CODE, type Attempt, type AttemptSummary, type RoundSubmission } from '@shared/contracts/attempts'
import type { ExamResult, StartedExam } from '@shared/contracts/exams'
import { createTestApp } from '../../../test/helpers'
import { attempts, challengeResults, challenges, users } from '../../db/schema'
import { BEFORE_ATTEMPTS } from './beforeAttempts'

// As if no question had changed since, so these tests still pass when the bank grows.
vi.mock('./beforeAttempts', async () => {
  const { fingerprint, PAPERS } = await import('../exams/papers')
  return { BEFORE_ATTEMPTS: Object.fromEntries(PAPERS.map((p) => [p.id, fingerprint(p)])) }
})

let t: Awaited<ReturnType<typeof createTestApp>>
type Student = { id: string; send: ReturnType<typeof t.as> }
let asha: Student
let bala: Student
let chen: Student

async function student(roll: string, name: string): Promise<Student> {
  const send = t.as(roll)
  await send('GET', '/api/me')
  const [row] = await t.db.update(users).set({ name }).where(eq(users.rollNo, roll.toUpperCase())).returning()
  return { id: row.id, send }
}

beforeAll(async () => {
  t = await createTestApp()
  asha = await student('cs23b001', 'Asha Rao')
  bala = await student('ee23b002', 'Bala Iyer')
  chen = await student('me23b003', 'Chen Das')
})
afterAll(() => t.close())
beforeEach(async () => {
  await t.db.delete(attempts)
  await t.db.delete(challenges)
})

async function challenge(examId: string) {
  const [{ id }] = await t.db
    .insert(challenges)
    .values({ challengerId: asha.id, opponentId: bala.id, examId, status: 'accepted', startsAt: new Date(Date.now() - 60_000) })
    .returning()
  return id
}

/** Picks the first option everywhere, except the last question, which stays blank. */
async function takePaper(who: Student, challengeId?: string, pick = 0) {
  const { body: paper } = await who.send('POST', '/api/exams/e4/start', { challengeId })
  const { seed, version, questions } = paper as StartedExam
  const answers = questions.map((_, i) => (i < questions.length - 1 ? pick : null))
  const work = { seed, version, answers, durationSecs: 300, challengeId }
  const submit = () => who.send('POST', '/api/exams/e4/submit', work)
  return { id: seed, work, submit, reply: (await submit()).body as ExamResult }
}

const round = (change: Partial<RoundSubmission> = {}): RoundSubmission => ({
  id: randomUUID(),
  inChallenge: false,
  paperId: 'cr3',
  title: 'Arrays and hashing',
  role: 'sde',
  minutes: 45,
  durationSecs: 900,
  problems: [
    { problemId: 'p1', title: 'Pair Sum', submitted: { lang: 'python', code: 'def f():\n\treturn "é\\n"' }, passed: 4, total: 6 },
    { problemId: 'p2', title: 'Room Booking', submitted: null, passed: 0, total: 5 },
  ],
  ...change,
})

const list = async (who: Student): Promise<AttemptSummary[]> => (await who.send('GET', '/api/attempts')).body
const open = async (who: Student, id: string): Promise<Attempt> => {
  const { status, body } = await who.send('GET', `/api/attempts/${id}`)
  expect(status).toBe(200)
  return body
}

test('a paper taken alone can be opened again, exactly as it was marked', async () => {
  const { id, reply } = await takePaper(asha)
  const saved = await open(asha, id)
  expect(saved).toMatchObject({ kind: 'mcq', title: 'Guesstimates', opponent: null, saved: true, score: reply.score, problems: [] })
  expect(saved.questions).toEqual(reply.review)
  expect(saved.questions.map((q) => q.picked)).toEqual([0, 0, 0, 0, 0, 0, 0, null])

  const [row, ...rest] = await list(asha)
  expect(rest).toEqual([])
  const { questions: _, problems: __, ...light } = saved
  expect(row).toEqual(light)
})

test('a paper sent twice is one attempt, and different answers cannot replace the first', async () => {
  const { id, work, submit, reply } = await takePaper(asha)
  expect((await Promise.all([submit(), submit()])).map((r) => r.status)).toEqual([200, 200])

  const right = { ...work, answers: reply.review.map((q) => q.answer) }
  expect((await asha.send('POST', '/api/exams/e4/submit', right)).status).toBe(409)
  expect(await list(asha)).toHaveLength(1)
  expect((await open(asha, id)).questions).toEqual(reply.review)
})

test('in a challenge each student sees only their own answers, and none before finishing', async () => {
  const id = await challenge('e4')
  const { reply } = await takePaper(asha, id, 1)
  const url = `/api/attempts/${id}`
  const early = await bala.send('GET', url)
  expect(early.status).toBe(404)
  expect(early.body).toEqual((await bala.send('GET', `/api/attempts/${randomUUID()}`)).body)
  expect(await list(bala)).toEqual([])

  const his = await takePaper(bala, id, 2)
  expect((await open(asha, id)).questions).toEqual(reply.review)
  expect((await open(bala, id)).questions).toEqual(his.reply.review)
  expect(await list(asha)).toMatchObject([{ id, opponent: 'Bala Iyer' }])
  expect(await list(bala)).toMatchObject([{ id, opponent: 'Asha Rao' }])
  expect((await chen.send('GET', url)).status).toBe(404)
})

test('nobody opens another student’s attempt taken alone', async () => {
  const { id } = await takePaper(asha)
  await asha.send('POST', '/api/attempts', round())
  for (const { id } of await list(asha)) expect((await bala.send('GET', `/api/attempts/${id}`)).status).toBe(404)
  expect(await list(bala)).toEqual([])
  // Sending something under her id makes his own attempt, and leaves hers alone.
  expect((await bala.send('POST', '/api/attempts', round({ id }))).status).toBe(200)
  expect(await open(asha, id)).toMatchObject({ kind: 'mcq' })
  expect(await open(bala, id)).toMatchObject({ kind: 'coding' })
})

test('a coding round taken alone keeps the code, and sending it twice saves it once', async () => {
  const work = round()
  for (let i = 0; i < 2; i++) {
    expect(await asha.send('POST', '/api/attempts', work)).toEqual({ status: 200, body: { challenge: null } })
  }
  expect(await list(asha)).toMatchObject([{ id: work.id, kind: 'coding', score: 4, total: 11, opponent: null }])
  expect(await open(asha, work.id)).toMatchObject({ questions: [], problems: work.problems })

  const better = round({ id: work.id, problems: [{ ...work.problems[0], passed: 6 }, work.problems[1]] })
  expect((await asha.send('POST', '/api/attempts', better)).status).toBe(409)
  expect((await open(asha, work.id)).score).toBe(4)
})

test('a round judged days later says when it ended, and one from a clock that is ahead says now', async () => {
  const early = round({ finishedAt: '2026-01-02T03:04:05.000Z' })
  const late = round({ finishedAt: '2100-01-01T00:00:00.000Z' })
  for (const work of [early, late]) expect((await asha.send('POST', '/api/attempts', work)).status).toBe(200)
  expect((await open(asha, early.id)).finishedAt).toBe(early.finishedAt)
  expect(Date.parse((await open(asha, late.id)).finishedAt)).toBeLessThanOrEqual(Date.now())
})

test('a coding round in a challenge sends the score and keeps the code to its author', async () => {
  const id = await challenge('cr3')
  const work = round({ id, inChallenge: true })
  expect((await chen.send('POST', '/api/attempts', work)).status).toBe(404)
  expect((await asha.send('POST', '/api/attempts', { ...work, paperId: 'cr4' })).status).toBe(400)
  const { body } = await asha.send('POST', '/api/attempts', work)
  expect(body.challenge).toMatchObject({ id, mine: { score: 4, total: 11, durationSecs: 900 }, theirs: null })
  expect((await bala.send('GET', `/api/attempts/${id}`)).status).toBe(404)

  const other = round({ id, inChallenge: true, problems: [{ ...work.problems[1], passed: 5, submitted: { lang: 'cpp', code: 'mine' } }] })
  const finished = await bala.send('POST', '/api/attempts', other)
  expect(finished.body.challenge).toMatchObject({ status: 'finished', theirs: { score: 4 } })
  expect(JSON.stringify(finished.body)).not.toContain('return')
  expect((await open(asha, id)).problems).toEqual(work.problems)
  expect((await open(bala, id)).problems).toEqual(other.problems)
})

test('work done alone cannot take the id of a challenge, so the challenge can still be handed in', async () => {
  const id = await challenge('cr3')
  expect((await asha.send('POST', '/api/attempts', round({ id }))).status).toBe(400)
  expect((await asha.send('POST', '/api/attempts', round({ id, inChallenge: true }))).status).toBe(200)

  const paper = await challenge('e4')
  const { work } = await takePaper(asha)
  expect((await asha.send('POST', '/api/exams/e4/submit', { ...work, seed: paper })).status).toBe(400)
  expect((await takePaper(asha, paper)).reply.challenge).toMatchObject({ id: paper })
})

test('a refused result saves no attempt', async () => {
  const id = await challenge('cr3')
  await t.db.update(challenges).set({ status: 'pending' })
  expect((await asha.send('POST', '/api/attempts', round({ id, inChallenge: true }))).status).toBe(409)
  expect(await list(asha)).toEqual([])
})

test.each<[string, Partial<RoundSubmission['problems'][number]>]>([
  ['more passed than there are', { passed: 7 }],
  ['tests passed by nothing', { submitted: null }],
  ['code over the limit', { submitted: { lang: 'python', code: 'x'.repeat(MAX_CODE + 1) } }],
  ['a language that is a sentence', { submitted: { lang: 'my favourite one', code: '' } }],
  ['a problem with no tests', { passed: 0, total: 0 }],
])('refuses %s', async (_, change) => {
  const work = round()
  const problems = [{ ...work.problems[0], ...change }]
  expect((await asha.send('POST', '/api/attempts', { ...work, problems })).status).toBe(400)
  expect((await asha.send('POST', '/api/attempts', { ...work, problems: Array(6).fill(work.problems[0]) })).status).toBe(400)
  expect(await list(asha)).toEqual([])
})

test('code the database cannot store is saved without those characters, not lost', async () => {
  const work = round()
  work.problems[0].submitted!.code = 'a\0b\ud800c\u0001\td\r\n😀'
  expect((await asha.send('POST', '/api/attempts', work)).status).toBe(200)
  expect((await open(asha, work.id)).problems[0].submitted!.code).toBe('a\uFFFDb\uFFFDc\uFFFD\td\r\n😀')
  expect((await asha.send('POST', '/api/attempts', work)).status).toBe(200)
})

test(`the newest ${MAX_ATTEMPTS} are kept, and nobody else’s go`, async () => {
  const theirs = round()
  await bala.send('POST', '/api/attempts', theirs)
  const { id: _, inChallenge: __, problems: items, ...rest } = round()
  await t.db.insert(attempts).values(
    Array.from({ length: MAX_ATTEMPTS }, (_, i) => ({
      ...rest,
      id: randomUUID(),
      title: `Round ${i}`,
      userId: asha.id,
      kind: 'coding' as const,
      score: 0,
      total: 1,
      items,
      finishedAt: new Date(Date.UTC(2020, 0, 1, 0, i)),
    })),
  )
  await takePaper(asha)
  const titles = (await list(asha)).map((a) => a.title)
  expect(titles).toHaveLength(MAX_ATTEMPTS)
  expect([titles[0], titles.at(-1)]).toEqual(['Guesstimates', 'Round 1'])
  expect(await list(bala)).toHaveLength(1)
})

test('an attempt outlives the challenge it was made in', async () => {
  const id = await challenge('e4')
  await takePaper(asha, id)
  await t.db.delete(challenges)
  expect(await open(asha, id)).toMatchObject({ saved: true, opponent: null })
})

test('a challenge from before attempts were saved shows its questions, and says the picks are missing', async () => {
  const id = await challenge('e4')
  const { reply } = await takePaper(asha, id)
  await t.db.delete(attempts)

  expect(await list(asha)).toMatchObject([{ id, kind: 'mcq', title: 'Guesstimates', saved: false, opponent: 'Bala Iyer' }])
  const old = await open(asha, id)
  expect(old).toMatchObject({ saved: false, score: reply.score })
  expect(old.questions).toEqual(reply.review.map(({ picked: _, ...q }) => q))

  // He hasn't finished it, so he gets nothing.
  expect((await bala.send('GET', `/api/attempts/${id}`)).status).toBe(404)
  expect(await list(bala)).toEqual([])
  expect((await chen.send('GET', `/api/attempts/${id}`)).status).toBe(404)
})

test('an old challenge whose questions may have changed shows only the score', async () => {
  const id = await challenge('e4')
  await t.db.insert(challengeResults).values({ challengeId: id, userId: asha.id, score: 3, total: 9, durationSecs: 60 })
  expect(await open(asha, id)).toMatchObject({ saved: false, score: 3, questions: [] })

  await t.db.update(challengeResults).set({ total: 8 })
  expect((await open(asha, id)).questions).toHaveLength(8)
  const now = BEFORE_ATTEMPTS.e4
  BEFORE_ATTEMPTS.e4 = 'before a question was edited'
  expect((await open(asha, id)).questions).toEqual([])
  BEFORE_ATTEMPTS.e4 = now
})

test('an old coding round has only its score', async () => {
  const id = await challenge('cr3')
  await t.db.insert(challengeResults).values({ challengeId: id, userId: asha.id, score: 3, total: 9, durationSecs: 60 })
  expect(await open(asha, id)).toMatchObject({ kind: 'coding', paperId: 'cr3', title: null, saved: false, questions: [], problems: [] })
})
