import { eq } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { START_DELAYS, type Challenge, type ChallengeResult, type ChallengeUpdates, type Friend, type FriendProfile, type LeaderboardRow } from '@shared/contracts/friends'
import { PROBLEM_IDS } from '@shared/problemIds'
import type { Me } from '@shared/contracts/me'
import { bestStreak, currentStreak, shiftDay } from '@shared/streak'
import { createTestApp } from '../../../test/helpers'
import { indiaDay } from '../../day'
import { activityDays, challengeResults, challenges, friendships, progressItems, users } from '../../db/schema'

let t: Awaited<ReturnType<typeof createTestApp>>
type Student = { id: string; send: ReturnType<typeof t.as> }
let asha: Student
let bala: Student
let chen: Student

async function student(roll: string, name: string): Promise<Student> {
  const send = t.as(roll)
  await send('GET', '/api/friends')
  const [row] = await t.db
    .update(users)
    .set({ name, cgpa: '9.99', branch: 'Physics' })
    .where(eq(users.rollNo, roll.toUpperCase()))
    .returning()
  return { id: row.id, send }
}

async function befriend(a: Student, b: Student) {
  await a.send('POST', '/api/friends/requests', { userId: b.id })
  await b.send('POST', '/api/friends/requests', { userId: a.id })
}

const MINUTE = 60_000
const inMins = (n: number) => new Date(Date.now() + n * MINUTE)
const inHours = (n: number) => inMins(n * 60)

const challengeBala = (startsInMins = 0, examId = 'cr2') =>
  asha.send('POST', '/api/friends/challenges', { opponentId: bala.id, examId, startsInMins })
const answer = (who: Student, id: string, verb: 'accept' | 'decline') =>
  who.send('POST', `/api/friends/challenges/${id}/${verb}`)
const listOf = async (who: Student): Promise<Challenge[]> => (await who.send('GET', '/api/friends/challenges')).body

/** One from Asha to Bala as it was kept when the sender picked a fixed time. */
async function fixedTime(values: Partial<typeof challenges.$inferInsert>) {
  const [{ id }] = await t.db
    .insert(challenges)
    .values({ challengerId: asha.id, opponentId: bala.id, examId: 'cr2', startsAt: inHours(2), ...values })
    .returning()
  return id
}

beforeAll(async () => {
  t = await createTestApp()
  asha = await student('cs23b001', 'Asha Rao')
  bala = await student('ee23b002', 'Bala Iyer')
  chen = await student('me23b003', 'Chen Das')
})
afterAll(() => t.close())
beforeEach(async () => {
  await t.db.delete(friendships)
  await t.db.delete(challenges)
  await t.db.delete(activityDays)
  await t.db.delete(progressItems)
})
afterEach(() => vi.useRealTimers())

test('a request goes from sent to accepted to removed', async () => {
  const sent = await asha.send('POST', '/api/friends/requests', { userId: bala.id })
  expect(sent.status).toBe(200)
  expect(sent.body.person.name).toBe('Bala Iyer')

  const { body: forBala } = await bala.send('GET', '/api/friends')
  expect(forBala).toMatchObject({ friends: [], incoming: [{ id: sent.body.id, person: { id: asha.id } }], outgoing: [] })
  const { body: forAsha } = await asha.send('GET', '/api/friends')
  expect(forAsha).toMatchObject({ friends: [], incoming: [], outgoing: [{ id: sent.body.id }] })

  expect((await bala.send('POST', `/api/friends/requests/${sent.body.id}/accept`)).status).toBe(204)
  expect((await asha.send('GET', '/api/friends')).body.friends).toMatchObject([{ id: bala.id }])

  expect((await asha.send('DELETE', `/api/friends/${bala.id}`)).status).toBe(204)
  expect((await bala.send('GET', '/api/friends')).body.friends).toEqual([])
  expect((await asha.send('DELETE', `/api/friends/${bala.id}`)).status).toBe(404)
})

test('asking someone who already asked you makes you friends', async () => {
  await befriend(asha, bala)
  expect(await t.db.select().from(friendships)).toMatchObject([{ status: 'accepted' }])
})

test('repeated and simultaneous requests keep one row', async () => {
  const ask = (from: Student, to: Student) => from.send('POST', '/api/friends/requests', { userId: to.id })
  const replies = await Promise.all([ask(asha, bala), ask(asha, bala), ask(bala, asha), ask(bala, asha)])
  expect(replies.map((r) => r.status)).toEqual([200, 200, 200, 200])
  expect((await ask(asha, bala)).status).toBe(200)
  expect(await t.db.select().from(friendships)).toMatchObject([{ status: 'accepted' }])
})

test('you can’t add yourself, a stranger’s id or a bad id', async () => {
  const ask = (userId: string) => asha.send('POST', '/api/friends/requests', { userId })
  expect((await ask(asha.id)).status).toBe(400)
  expect((await ask(asha.id.toUpperCase())).status).toBe(400)
  expect((await ask('00000000-0000-4000-8000-000000000000')).status).toBe(404)
  expect((await ask('nope')).status).toBe(400)
})

test('only the person asked can accept, and a third student finds nothing', async () => {
  const { body: request } = await asha.send('POST', '/api/friends/requests', { userId: bala.id })
  const accept = `/api/friends/requests/${request.id}/accept`
  expect((await asha.send('POST', accept)).status).toBe(404)
  expect((await chen.send('POST', accept)).status).toBe(404)
  expect((await chen.send('DELETE', `/api/friends/requests/${request.id}`)).status).toBe(404)
  expect((await chen.send('GET', '/api/friends')).body).toEqual({ friends: [], incoming: [], outgoing: [] })

  expect((await bala.send('POST', accept)).status).toBe(204)
  expect((await bala.send('POST', accept)).status).toBe(204)
  // A friendship ends through DELETE /friends/:userId, not by its old request id.
  expect((await asha.send('DELETE', `/api/friends/requests/${request.id}`)).status).toBe(404)
})

test('either side can drop a pending request', async () => {
  for (const by of [asha, bala]) {
    const { body } = await asha.send('POST', '/api/friends/requests', { userId: bala.id })
    expect((await by.send('DELETE', `/api/friends/requests/${body.id}`)).status).toBe(204)
    expect(await t.db.select().from(friendships)).toEqual([])
  }
})

test('search finds by name or roll number, says how you are connected, and leaks nothing', async () => {
  await asha.send('POST', '/api/friends/requests', { userId: bala.id })
  const search = async (who: Student, q: string) =>
    (await who.send('GET', `/api/friends/people?q=${encodeURIComponent(q)}`)).body

  expect(await search(asha, 'bala')).toEqual([
    { id: bala.id, name: 'Bala Iyer', rollNo: 'EE23B002', branch: 'Physics', targetRoles: [], relation: 'outgoing' },
  ])
  expect(await search(bala, 'CS23')).toMatchObject([{ id: asha.id, relation: 'incoming' }])
  expect(await search(chen, 'asha')).toMatchObject([{ relation: 'none' }])
  await bala.send('POST', '/api/friends/requests', { userId: asha.id })
  expect(await search(asha, 'bala')).toMatchObject([{ relation: 'friend' }])

  expect(await search(asha, 'asha')).toEqual([])
  expect(await search(asha, '%%%')).toEqual([])
  expect(await search(asha, 'b_l')).toEqual([])
  expect(await search(asha, 'ba\\')).toEqual([])
})

test('search needs three characters and returns at most 20', async () => {
  expect((await asha.send('GET', '/api/friends/people?q=%20ba%20')).status).toBe(400)
  await t.db.insert(users).values(
    Array.from({ length: 25 }, (_, i) => ({
      id: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`,
      email: `bt23b0${10 + i}@smail.iitm.ac.in`,
      rollNo: `BT23B0${10 + i}`,
      name: `Batchmate ${i}`,
    })),
  )
  expect((await asha.send('GET', '/api/friends/people?q=batchmate')).body).toHaveLength(20)
})

test('search is limited per student', async () => {
  const dina = await student('na23b009', 'Dina')
  let last = 200
  for (let i = 0; i < 101; i++) last = (await dina.send('GET', '/api/friends/people?q=zzz')).status
  expect(last).toBe(429)
  const { body } = await dina.send('GET', '/api/friends/people?q=zzz')
  expect(body.error.message).toMatch(/^Too many searches\. Try again in /)
  expect((await chen.send('GET', '/api/friends/people?q=zzz')).status).toBe(200)
})

test('the leaderboard ranks only me and my friends, from real activity', async () => {
  const today = indiaDay()
  const day = (back: number) => shiftDay(today, -back)
  await befriend(asha, bala)
  await t.db.insert(activityDays).values([
    { userId: asha.id, day: day(1), count: 2 },
    { userId: asha.id, day: day(2), count: 1 },
    { userId: bala.id, day: day(0), count: 3 },
    { userId: bala.id, day: day(1), count: 0 },
    { userId: bala.id, day: day(7), count: 50 },
    { userId: chen.id, day: day(0), count: 45 },
  ])
  await t.db.insert(progressItems).values([
    { userId: bala.id, kind: 'problem', itemId: 'cp-pair-sum' },
    { userId: bala.id, kind: 'problem', itemId: 'cp-room-booking' },
    { userId: bala.id, kind: 'resource', itemId: 'r1' },
    { userId: asha.id, kind: 'problem', itemId: 'cp-pair-sum' },
  ])

  const { body: week } = await asha.send('GET', '/api/friends/leaderboard')
  expect(week).toMatchObject([
    { id: asha.id, isMe: true, rank: 1, weekCount: 3, streak: 2, solved: 1 },
    { id: bala.id, isMe: false, rank: 1, weekCount: 3, streak: 1, solved: 2 },
  ])
  const { body: all } = await asha.send('GET', '/api/friends/leaderboard?range=all')
  expect(all).toMatchObject([
    { id: bala.id, rank: 1 },
    { id: asha.id, rank: 2 },
  ])
  expect(JSON.stringify([week, all])).not.toMatch(/"9\.99"|smail/)

  const { body: alone } = await chen.send('GET', '/api/friends/leaderboard')
  expect(alone).toMatchObject([{ id: chen.id, rank: 1, weekCount: 45 }])
  expect(alone).toHaveLength(1)
})

test('made-up problems don’t count as solved, and one huge day doesn’t win the week', async () => {
  await befriend(asha, bala)
  const ids = Array.from({ length: 1200 }, (_, i) => `made-up-${i}`)
  await asha.send('PUT', '/api/me/items', { kind: 'problem', ids: [...ids.slice(1), 'cp-pair-sum'], done: true, log: true })

  const { body } = await bala.send('GET', '/api/friends/leaderboard')
  expect(body[0]).toMatchObject({ id: asha.id, solved: 1, weekCount: 50 })
})

test('a practice case counts as activity but never as a solved problem', async () => {
  await befriend(asha, bala)
  for (const kind of ['resource', 'problem']) {
    await asha.send('PUT', '/api/me/items', { kind, ids: ['pc-chai-on-campus'], done: true, log: true })
  }
  const { body } = await bala.send('GET', '/api/friends/leaderboard')
  expect(body[0]).toMatchObject({ id: asha.id, solved: 0, weekCount: 2 })
})

test('nothing sent about another student includes their email or CGPA', async () => {
  await befriend(asha, bala)
  const { body } = await asha.send('GET', '/api/friends')
  expect(Object.keys(body.friends[0]).sort()).toEqual(
    ['branch', 'id', 'name', 'rollNo', 'solved', 'streak', 'targetRoles', 'weekCount'],
  )
})

/** An accepted challenge from Asha to Bala that started an hour ago. */
async function runningChallenge() {
  await befriend(asha, bala)
  const { body } = await challengeBala()
  await answer(bala, body.id, 'accept')
  await startedAgo(body.id, 1)
  return `/api/friends/challenges/${body.id}`
}

/** Hands in a coding round with one problem, and answers with the challenge. */
async function finish(who: Student, url: string, { score, total, durationSecs }: ChallengeResult) {
  const { status, body } = await who.send('POST', '/api/attempts', {
    id: url.split('/').at(-1),
    inChallenge: true,
    paperId: 'cr2',
    title: 'One array problem',
    role: 'sde',
    minutes: 20,
    durationSecs,
    problems: [{ problemId: 'p1', title: 'Pair Sum', submitted: { lang: 'python', code: 'pass' }, passed: score, total }],
  })
  return { status, body: body.challenge ?? body }
}

/** Moves the start time or, before it is accepted, when it was sent. */
const startedAgo = (id: string, hours: number) =>
  t.db.update(challenges).set({ startsAt: inHours(-hours), createdAt: inHours(-hours) }).where(eq(challenges.id, id))

test('challenges are for friends, and start one of the offered minutes after accepting', async () => {
  expect((await challengeBala()).status).toBe(404)
  await asha.send('POST', '/api/friends/requests', { userId: bala.id })
  expect((await challengeBala()).status).toBe(404)
  await bala.send('POST', '/api/friends/requests', { userId: asha.id })

  const toHerself = { opponentId: asha.id, examId: 'cr2', startsInMins: 0 }
  expect((await asha.send('POST', '/api/friends/challenges', toHerself)).status).toBe(404)
  for (const mins of [-5, 1, 60, 5.5, '5', null]) {
    const body = { opponentId: bala.id, examId: 'cr2', startsInMins: mins }
    expect((await asha.send('POST', '/api/friends/challenges', body)).status).toBe(400)
  }
  const old = { opponentId: bala.id, examId: 'cr2', startsAt: inHours(2) }
  expect(await asha.send('POST', '/api/friends/challenges', old)).toMatchObject({
    status: 400,
    body: { error: { message: 'This page is out of date. Reload it, then send the challenge again.' } },
  })
  expect(await t.db.select().from(challenges)).toEqual([])
})

test('until it is accepted a challenge has no start time, and it can be accepted for 24 hours', async () => {
  await befriend(asha, bala)
  const before = Date.now()
  const { body } = await challengeBala(5)
  expect(body).toMatchObject({
    opponent: { id: bala.id },
    sentByMe: true,
    examId: 'cr2',
    startsInMins: 5,
    startsAt: null,
    status: 'pending',
    mine: null,
    theirs: null,
  })
  const runsOut = Date.parse(body.closesAt)
  expect(runsOut).toBeGreaterThanOrEqual(before + 24 * 60 * MINUTE)
  expect(runsOut).toBeLessThanOrEqual(Date.now() + 24 * 60 * MINUTE)
  expect(await listOf(bala)).toMatchObject([{ id: body.id, opponent: { id: asha.id }, sentByMe: false, startsAt: null }])
})

test.each(START_DELAYS)('it starts %i minutes after the friend accepts, however long that took', async (mins) => {
  await befriend(asha, bala)
  const { body } = await challengeBala(mins)
  await startedAgo(body.id, 20)

  const before = Date.now()
  const accepted: Challenge = (await answer(bala, body.id, 'accept')).body
  const startsAt = Date.parse(accepted.startsAt!)
  expect(accepted.status).toBe('accepted')
  expect(startsAt).toBeGreaterThanOrEqual(before + mins * MINUTE)
  expect(startsAt).toBeLessThanOrEqual(Date.now() + mins * MINUTE)
  expect(Date.parse(accepted.closesAt)).toBe(startsAt + 24 * 60 * MINUTE)
  expect(await listOf(asha)).toMatchObject([{ startsAt: accepted.startsAt, closesAt: accepted.closesAt }])

  const early = await finish(asha, `/api/friends/challenges/${body.id}`, { score: 1, total: 5, durationSecs: 60 })
  expect(early.status).toBe(mins ? 409 : 200)
})

test('accepting again, at once or later, does not move the start time', async () => {
  await befriend(asha, bala)
  const { body } = await challengeBala(10)
  const both = await Promise.all([answer(bala, body.id, 'accept'), answer(bala, body.id, 'accept')])
  expect(both.map((r) => r.status)).toEqual([200, 200])
  expect(both[1].body).toEqual(both[0].body)

  vi.useFakeTimers({ toFake: ['Date'], now: inMins(4) })
  expect((await answer(bala, body.id, 'accept')).body).toEqual(both[0].body)
  expect(await listOf(asha)).toMatchObject([{ startsAt: both[0].body.startsAt }])
})

test('accepting and declining at the same moment leaves one answer, and only that one is confirmed', async () => {
  await befriend(asha, bala)
  for (const verbs of [['accept', 'decline'], ['decline', 'accept']] as const) {
    await t.db.delete(challenges)
    const { body } = await challengeBala(5)
    const replies = await Promise.all(verbs.map((verb) => answer(bala, body.id, verb)))
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409])
    const confirmed: Challenge = replies.find((r) => r.status === 200)!.body
    const refused = replies.find((r) => r.status === 409)!.body
    expect(refused.error.message).toBe(`You’ve already ${confirmed.status} this challenge.`)
    const [seen] = await listOf(asha)
    expect(seen).toMatchObject({ status: confirmed.status, startsAt: confirmed.startsAt })
    expect(seen.startsAt === null).toBe(seen.status === 'declined')
  }
})

test('an answer in the last second counts, and one second too late neither counts', async () => {
  await befriend(asha, bala)
  const { body } = await challengeBala(5)
  const runsOut = Date.parse(body.closesAt)
  vi.useFakeTimers({ toFake: ['Date'], now: runsOut })
  expect((await answer(bala, body.id, 'accept')).body.error.message).toBe('This challenge has expired.')
  expect((await answer(bala, body.id, 'decline')).status).toBe(409)
  expect(await listOf(asha)).toMatchObject([{ status: 'expired', startsAt: null, closesAt: body.closesAt }])

  vi.setSystemTime(runsOut - 1000)
  await answer(bala, body.id, 'accept')
  vi.setSystemTime(runsOut + 1000)
  expect(await listOf(asha)).toMatchObject([
    { status: 'accepted', startsAt: new Date(runsOut - 1000 + 5 * MINUTE).toISOString() },
  ])
})

test('a challenge that runs out between opening it and answering it is not accepted', async () => {
  await befriend(asha, bala)
  const { body } = await challengeBala()
  const runsOut = Date.parse(body.closesAt)
  // The clock is read once to see whether it is open, and again to answer it.
  const clock = vi.spyOn(Date, 'now').mockReturnValue(runsOut + 1)
  clock.mockReturnValueOnce(runsOut - 1)
  const { status } = await answer(bala, body.id, 'accept')
  clock.mockRestore()
  expect(status).toBe(409)
  expect(await t.db.select().from(challenges)).toMatchObject([{ status: 'pending' }])
})

test('sending the same challenge again finds the first, even if it was just accepted', async () => {
  await befriend(asha, bala)
  const copies = await Promise.all([challengeBala(5), challengeBala(5), challengeBala(5)])
  const [{ id }] = copies.map((r) => r.body)
  expect(copies.map((r) => r.body.id)).toEqual([id, id, id])

  const { body: accepted } = await answer(bala, id, 'accept')
  expect((await challengeBala(5)).body).toMatchObject({ id, status: 'accepted', startsAt: accepted.startsAt })
  expect(await listOf(asha)).toHaveLength(1)

  // Another paper or another start is another challenge, and so is a rematch later on.
  expect((await challengeBala(10)).body.id).not.toBe(id)
  expect((await challengeBala(5, 'cr3')).body.id).not.toBe(id)
  await startedAgo(id, 1)
  expect((await challengeBala(5)).body.id).not.toBe(id)
})

test('after a decline, or once it has run out, the same challenge can be sent again', async () => {
  await befriend(asha, bala)
  const first = (await challengeBala()).body.id
  await answer(bala, first, 'decline')
  const second = (await challengeBala()).body.id
  expect(second).not.toBe(first)
  await startedAgo(second, 25)
  expect((await challengeBala()).body).toMatchObject({ status: 'pending' })
  expect(await listOf(asha)).toHaveLength(3)
})

test('a friend can only have five challenges open with you, so yours stay in the list', async () => {
  await befriend(asha, bala)
  const send = (n: number) => challengeBala(0, `paper-${n}`)
  const sent = await Promise.all([1, 2, 3, 4, 5, 6, 7].map(send))
  expect(sent.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 200, 429, 429])
  const open = await listOf(bala)
  expect(open).toHaveLength(5)

  // Accepting one doesn't make room for another, and neither does one score. Both scores do.
  await answer(bala, open[0].id, 'accept')
  const result = { challengeId: open[0].id, score: 1, total: 5, durationSecs: 60 }
  await t.db.insert(challengeResults).values({ ...result, userId: asha.id })
  expect((await send(8)).body.error.message).toMatch(/^5 challenges you sent Bala Iyer are still open/)
  await t.db.insert(challengeResults).values({ ...result, userId: bala.id })
  expect((await send(8)).status).toBe(200)
  expect((await send(9)).status).toBe(429)

  await t.db.update(challenges).set({ startsAt: inHours(-25) })
  expect((await send(9)).status).toBe(200)
})

test('declining doesn’t let a friend send five more at once, but an hour later they can', async () => {
  await befriend(asha, bala)
  const sendAndDecline = async () => {
    const { status, body } = await challengeBala()
    if (status === 200) await answer(bala, body.id, 'decline')
    return status
  }
  const statuses = []
  for (let i = 0; i < 6; i++) statuses.push(await sendAndDecline())
  expect(statuses).toEqual([200, 200, 200, 200, 200, 429])
  await t.db.update(challenges).set({ createdAt: inMins(-61) })
  expect(await sendAndDecline()).toBe(200)
})

test('one with a fixed time keeps it when it is accepted, and closes 24 hours after it', async () => {
  await befriend(asha, bala)
  const startsAt = inHours(30)
  const id = await fixedTime({ startsAt, createdAt: inHours(-48) })
  const fixed = { startsInMins: null, startsAt: startsAt.toISOString(), closesAt: new Date(+startsAt + 24 * 60 * MINUTE).toISOString() }
  expect(await listOf(bala)).toMatchObject([{ id, status: 'pending', ...fixed }])

  const { body } = await answer(bala, id, 'accept')
  expect(body).toMatchObject({ status: 'accepted', ...fixed })
  const result = { score: 1, total: 5, durationSecs: 60 }
  expect((await finish(asha, `/${id}`, result)).body.error.message).toBe('This challenge hasn’t started yet.')
  await startedAgo(id, 1)
  expect((await finish(asha, `/${id}`, result)).status).toBe(200)
})

test('one with a fixed time can still be accepted until 24 hours after it', async () => {
  await befriend(asha, bala)
  const late = await fixedTime({ startsAt: inHours(-23) })
  const gone = await fixedTime({ startsAt: inHours(-25) })
  expect((await answer(bala, late, 'accept')).body).toMatchObject({ status: 'accepted' })
  expect((await answer(bala, gone, 'accept')).status).toBe(409)
  const declined = await fixedTime({})
  expect((await answer(bala, declined, 'decline')).body.startsAt).not.toBeNull()
})

test('the timer gets the server’s clock and what can still change, and nothing about other students', async () => {
  await befriend(asha, bala)
  const updates = async (who: Student): Promise<ChallengeUpdates> =>
    (await who.send('GET', '/api/friends/challenges/updates')).body

  const waiting = (await challengeBala()).body.id
  const ended = await fixedTime({ status: 'accepted', startsAt: inHours(-27) })
  const later = await fixedTime({ startsAt: inHours(24 * 13) })
  const old = await fixedTime({ status: 'accepted', startsAt: inHours(-49) })
  const before = Date.now()
  const { now, challenges: found } = await updates(bala)
  expect(Date.parse(now)).toBeGreaterThanOrEqual(before)
  expect(Date.parse(now)).toBeLessThanOrEqual(Date.now())
  expect(found.map((c) => c.id)).toEqual([later, waiting, ended])

  const all = await listOf(bala)
  expect(all.map((c) => c.id)).toEqual([later, waiting, ended, old])
  expect(found).toEqual(all.slice(0, 3))
  expect((await updates(chen)).challenges).toEqual([])
  expect(JSON.stringify(found)).not.toMatch(/"9\.99"|smail/)
})

test('the timer counts the requests that wait for me, not those I sent or have answered', async () => {
  const requests = async (who: Student) => (await who.send('GET', '/api/friends/challenges/updates')).body.friendRequests
  await asha.send('POST', '/api/friends/requests', { userId: bala.id })
  await chen.send('POST', '/api/friends/requests', { userId: bala.id })
  expect([await requests(asha), await requests(bala), await requests(chen)]).toEqual([0, 2, 0])
  await bala.send('POST', '/api/friends/requests', { userId: asha.id })
  expect(await requests(bala)).toBe(1)
})

test('at most 50 requests can wait for an answer, and saying yes to someone still works', async () => {
  const others = await t.db
    .insert(users)
    .values(
      Array.from({ length: 50 }, (_, i) => ({
        id: `00000000-0000-4000-a000-${String(i).padStart(12, '0')}`,
        email: `zz24b1${10 + i}@smail.iitm.ac.in`,
        rollNo: `ZZ24B1${10 + i}`,
        name: `Junior ${i}`,
      })),
    )
    .returning()
  const ask = async (userId: string) => (await asha.send('POST', '/api/friends/requests', { userId })).status
  for (const { id } of others) expect(await ask(id)).toBe(200)
  expect(await ask(bala.id)).toBe(429)
  expect((await bala.send('GET', '/api/friends')).body.incoming).toEqual([])

  await chen.send('POST', '/api/friends/requests', { userId: asha.id })
  expect(await ask(chen.id)).toBe(200)
  expect((await asha.send('GET', '/api/friends')).body.friends).toMatchObject([{ id: chen.id }])
})

test('only the opponent answers a challenge, once', async () => {
  await befriend(asha, bala)
  const { body } = await challengeBala()
  const url = `/api/friends/challenges/${body.id}`
  expect((await asha.send('POST', `${url}/accept`)).status).toBe(403)
  expect((await chen.send('POST', `${url}/accept`)).status).toBe(404)
  expect((await chen.send('POST', `${url}/decline`)).status).toBe(404)
  expect((await chen.send('GET', '/api/friends/challenges')).body).toEqual([])

  expect((await bala.send('POST', `${url}/decline`)).body.status).toBe('declined')
  expect((await bala.send('POST', `${url}/decline`)).status).toBe(200)
  expect((await bala.send('POST', `${url}/accept`)).status).toBe(409)
})

test('a result counts once, and theirs stays hidden until both have finished', async () => {
  const url = await runningChallenge()
  const mine = { score: 3, total: 5, durationSecs: 600 }

  expect((await finish(chen, url, mine)).status).toBe(404)
  const sent = await finish(asha, url, mine)
  expect(sent.body).toMatchObject({ status: 'accepted', mine, theirs: null })
  // The same score again is a retry after a lost reply. A different one is a change.
  expect((await finish(asha, url, mine)).status).toBe(200)
  expect((await finish(asha, url, { ...mine, score: 5 })).status).toBe(409)

  expect((await bala.send('GET', '/api/friends/challenges')).body).toMatchObject([
    { status: 'accepted', mine: null, theirs: null },
  ])

  const other = { score: 4, total: 5, durationSecs: 700 }
  const done = await finish(bala, url, other)
  expect(done.body).toMatchObject({ status: 'finished', mine: other, theirs: mine })
  expect((await asha.send('GET', '/api/friends/challenges')).body).toMatchObject([
    { status: 'finished', mine, theirs: other },
  ])
})

test('a page from the release before can still hand in the score of a coding round, and only of that', async () => {
  const url = await runningChallenge()
  const mine = { score: 3, total: 5, durationSecs: 600 }
  expect((await chen.send('POST', `${url}/result`, mine)).status).toBe(404)
  expect((await asha.send('POST', `${url}/result`, mine)).body).toMatchObject({ status: 'accepted', mine, theirs: null })
  expect((await asha.send('POST', `${url}/result`, { ...mine, score: 5 })).status).toBe(409)
  expect((await bala.send('GET', '/api/friends/challenges')).body).toMatchObject([{ mine: null, theirs: null }])

  const paper = (await challengeBala(0, 'e4')).body.id
  await answer(bala, paper, 'accept')
  expect((await asha.send('POST', `/api/friends/challenges/${paper}/result`, mine)).status).toBe(400)
})

test('a result needs an accepted challenge that has started and not expired', async () => {
  const result = { score: 1, total: 5, durationSecs: 60 }
  await befriend(asha, bala)
  const { body } = await challengeBala()
  const url = `/api/friends/challenges/${body.id}`
  expect((await finish(asha, url, result)).status).toBe(409)

  await bala.send('POST', `${url}/accept`)
  await startedAgo(body.id, -1)
  expect((await finish(asha, url, result)).status).toBe(409)

  await startedAgo(body.id, 28)
  expect((await finish(asha, url, result)).status).toBe(409)
  expect((await asha.send('GET', '/api/friends/challenges')).body).toMatchObject([{ status: 'expired' }])

  // Late, but a round begun before the 24 hours were up can still be running.
  await startedAgo(body.id, 25)
  expect((await finish(asha, url, result)).body).toMatchObject({ status: 'expired', mine: result })
})

test('an unanswered challenge expires and can no longer be accepted or finished', async () => {
  await befriend(asha, bala)
  const { body } = await challengeBala()
  await startedAgo(body.id, 25)
  const url = `/api/friends/challenges/${body.id}`
  expect((await bala.send('POST', `${url}/accept`)).status).toBe(409)
  const result = { score: 1, total: 5, durationSecs: 60 }
  expect((await finish(bala, url, result)).status).toBe(409)
  await startedAgo(body.id, 28)
  expect((await finish(bala, url, result)).body.error.message).toBe('Nobody accepted this challenge within 24 hours.')
})

test('text the database cannot store gets a clear refusal', async () => {
  await befriend(asha, bala)
  expect((await asha.send('GET', '/api/friends/people?q=ab%00c')).status).toBe(400)
  const challenge = { opponentId: bala.id, examId: 'a\u0000', startsInMins: 0 }
  expect((await asha.send('POST', '/api/friends/challenges', challenge)).status).toBe(400)
})

test.each([
  { score: 6, total: 5, durationSecs: 60 },
  { score: -1, total: 5, durationSecs: 60 },
  { score: 0, total: 0, durationSecs: 60 },
  { score: 1, total: 9_000_000_000, durationSecs: 60 },
  { score: 1.5, total: 5, durationSecs: 60 },
])('refuses an impossible result %o', async (result) => {
  const url = await runningChallenge()
  expect((await finish(asha, url, result)).status).toBe(400)
})

test('unfriending cancels challenges nobody has answered and keeps the rest', async () => {
  const running = await runningChallenge()
  await challengeBala(0, 'cr3')
  await fixedTime({ examId: 'cr4' })
  await bala.send('DELETE', `/api/friends/${asha.id}`)
  const { body } = await bala.send('GET', '/api/friends/challenges')
  expect(body.map((c: { id: string }) => c.id)).toEqual([running.split('/').at(-1)])
})

test('a profile opens only for an accepted friend, and every refusal looks the same', async () => {
  const open = (who: Student, id: string) => who.send('GET', `/api/friends/${id}`)
  const refused = { status: 404, body: { error: { code: 'not_found', message: 'Friend not found.' } } }

  expect(await open(asha, '00000000-0000-4000-8000-000000000000')).toEqual(refused)
  expect(await open(asha, bala.id)).toEqual(refused)
  await asha.send('POST', '/api/friends/requests', { userId: bala.id })
  expect(await open(asha, bala.id)).toEqual(refused)
  expect(await open(bala, asha.id)).toEqual(refused)

  await bala.send('POST', '/api/friends/requests', { userId: asha.id })
  expect((await open(asha, bala.id)).body).toMatchObject({ id: bala.id, name: 'Bala Iyer' })
  expect((await open(bala, asha.id)).body).toMatchObject({ id: asha.id })
  expect(await open(chen, bala.id)).toEqual(refused)

  await bala.send('DELETE', `/api/friends/${asha.id}`)
  expect(await open(asha, bala.id)).toEqual(refused)
})

test('a profile holds counts and nothing private', async () => {
  await befriend(asha, bala)
  await bala.send('PATCH', '/api/me/profile', { year: '3rd year', targetRoles: ['quant'] })
  await bala.send('PUT', '/api/me/items', { kind: 'problem', ids: ['cp-pair-sum'], done: true, log: true })
  await bala.send('POST', '/api/forum/posts', {
    title: 'A post without a name',
    body: 'Hidden author',
    topic: 'general',
    flair: 'Question',
    isAnonymous: true,
  })

  // The browser can send any id. One that isn't a problem of ours is not a solved problem.
  await bala.send('PUT', '/api/me/items', { kind: 'problem', ids: ['made-up'], done: true, log: false })

  const { body } = await asha.send('GET', `/api/friends/${bala.id}`)
  expect(body).toEqual({
    id: bala.id,
    name: 'Bala Iyer',
    rollNo: 'EE23B002',
    branch: 'Physics',
    targetRoles: ['quant'],
    streak: 1,
    bestStreak: 1,
    weekCount: 1,
    solved: 1,
    activity: { [indiaDay()]: 1 },
    challenges: [],
  })
})

test('a profile lists 12 weeks of days, and the best streak counts older ones', async () => {
  const today = indiaDay()
  const day = (back: number) => shiftDay(today, -back)
  await befriend(asha, bala)
  await t.db.insert(activityDays).values([
    { userId: bala.id, day: day(5), count: 0 },
    { userId: bala.id, day: day(83), count: 4 },
    ...[84, 85, 86].map((back) => ({ userId: bala.id, day: day(back), count: 2 })),
    { userId: chen.id, day: day(0), count: 99 },
  ])
  const { body } = await asha.send('GET', `/api/friends/${bala.id}`)
  expect(body).toMatchObject({ activity: { [day(83)]: 4 }, streak: 0, bestStreak: 4, weekCount: 0 })
  expect(Object.keys(body.activity)).toEqual([day(83)])
})

test('the list, the leaderboard, the profile and the friend see the same numbers, midnight and missed days included', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  await befriend(asha, bala)

  const seen = async (at: string) => {
    vi.setSystemTime(new Date(at))
    const { friends }: { friends: Friend[] } = (await asha.send('GET', '/api/friends')).body
    const board: LeaderboardRow[] = (await asha.send('GET', '/api/friends/leaderboard')).body
    const profile: FriendProfile = (await asha.send('GET', `/api/friends/${bala.id}`)).body
    const own: FriendProfile = (await bala.send('GET', `/api/friends/${bala.id}`)).body
    const me: Me = (await bala.send('GET', '/api/me')).body

    const numbers = ({ streak, weekCount, solved }: Friend) => ({ streak, weekCount, solved })
    expect(numbers(profile)).toEqual(numbers(friends[0]))
    expect(numbers(profile)).toEqual(numbers(board.find((r) => r.id === bala.id)!))
    expect(own).toEqual(profile)

    const active = Object.keys(me.activity).filter((day) => me.activity[day] > 0)
    expect(profile.streak).toBe(currentStreak(active, me.today))
    expect(profile.bestStreak).toBe(bestStreak(active))
    expect(profile.solved).toBe(me.items.problem.length)
    expect(profile.activity).toEqual(Object.fromEntries(active.map((day) => [day, me.activity[day]])))
    return { ...numbers(profile), best: profile.bestStreak }
  }
  const solve = async (at: string, ...ids: string[]) => {
    vi.setSystemTime(new Date(at))
    await bala.send('PUT', '/api/me/items', { kind: 'problem', ids, done: true, log: true })
  }

  // 18:30 UTC is midnight in India, so these are the 14th, 15th, 16th and 18th there.
  await solve('2026-12-14T10:00:00Z', PROBLEM_IDS[0], PROBLEM_IDS[1])
  await solve('2026-12-14T18:30:00Z', PROBLEM_IDS[2])
  await solve('2026-12-16T18:29:59Z', PROBLEM_IDS[3])
  expect(await seen('2026-12-16T18:29:59Z')).toEqual({ streak: 3, weekCount: 4, solved: 4, best: 3 })
  expect(await seen('2026-12-16T18:30:00Z')).toEqual({ streak: 3, weekCount: 4, solved: 4, best: 3 })
  expect(await seen('2026-12-17T18:30:00Z')).toEqual({ streak: 0, weekCount: 4, solved: 4, best: 3 })

  await solve('2026-12-18T10:00:00Z', PROBLEM_IDS[4])
  expect(await seen('2026-12-18T10:00:00Z')).toEqual({ streak: 1, weekCount: 5, solved: 5, best: 3 })

  // The 14th is one of the last 7 days until midnight on the 20th.
  expect(await seen('2026-12-20T18:29:59Z')).toMatchObject({ weekCount: 5 })
  expect(await seen('2026-12-20T18:30:00Z')).toMatchObject({ weekCount: 3 })

  // Taking back a day's only item leaves a row with a count of zero.
  await solve('2026-12-21T10:00:00Z', PROBLEM_IDS[5])
  await bala.send('PUT', '/api/me/items', { kind: 'problem', ids: [PROBLEM_IDS[5]], done: false, log: true })
  expect(await seen('2026-12-21T10:00:00Z')).toEqual({ streak: 0, weekCount: 3, solved: 5, best: 3 })
})

test('a profile lists only the challenges both of us finished', async () => {
  const mine = { score: 3, total: 5, durationSecs: 600 }
  const theirs = { score: 4, total: 5, durationSecs: 700 }
  await befriend(bala, chen)

  const url = await runningChallenge()
  await finish(asha, url, mine)
  const halfway = await asha.send('GET', `/api/friends/${bala.id}`)
  expect(halfway.body.challenges).toEqual([])
  await finish(bala, url, theirs)
  // Still waiting for an answer, so it stays off the page.
  await challengeBala(0, 'cr3')

  const { body: forAsha } = await asha.send('GET', `/api/friends/${bala.id}`)
  expect(forAsha.challenges).toMatchObject([
    { examId: 'cr2', status: 'finished', opponent: { id: bala.id }, mine, theirs },
  ])
  expect(forAsha.challenges).toHaveLength(1)
  const { body: forBala } = await bala.send('GET', `/api/friends/${asha.id}`)
  expect(forBala.challenges).toMatchObject([{ opponent: { id: asha.id }, mine: theirs, theirs: mine }])

  // Chen is Bala's friend too, but that challenge has nothing to do with Chen.
  expect((await chen.send('GET', `/api/friends/${bala.id}`)).body.challenges).toEqual([])
  expect((await bala.send('GET', `/api/friends/${bala.id}`)).body.challenges).toEqual([])
})
