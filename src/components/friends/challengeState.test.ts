import { expect, test } from 'vitest'
import type { Challenge } from '@shared/contracts/friends'
import { dayAndTime, stageOf, startWhen, statusLine } from './challengeState'

const start = new Date(2026, 11, 26, 21, 0)
const at = (hours: number) => start.getTime() + hours * 3_600_000
const score = (n: number) => ({ score: n, total: 5, durationSecs: 90 })

const make = (over: Partial<Challenge>): Challenge => ({
  id: 'c',
  opponent: { id: 'b', name: 'Bala Iyer', rollNo: 'EE23B002', branch: '', targetRoles: [] },
  sentByMe: true,
  examId: 'e1',
  startsInMins: 0,
  startsAt: start.toISOString(),
  closesAt: new Date(at(24)).toISOString(),
  status: 'accepted',
  mine: null,
  theirs: null,
  ...over,
})

test('a paper can only be started between the start time and 24 hours later', () => {
  expect(stageOf(make({}), at(-0.1))).toBe('upcoming')
  expect(stageOf(make({}), at(0))).toBe('ready')
  expect(stageOf(make({}), at(24))).toBe('past')
  expect(stageOf(make({ mine: score(3) }), at(1))).toBe('waiting')
})

test('a pending challenge waits on the right person', () => {
  expect(stageOf(make({ status: 'pending' }), at(-1))).toBe('sent')
  expect(stageOf(make({ status: 'pending', sentByMe: false }), at(-1))).toBe('answer')
  expect(stageOf(make({ status: 'pending', sentByMe: false }), at(25))).toBe('past')
})

test('an unanswered challenge says how long after accepting it starts', () => {
  const when = (over: Partial<Challenge>) => startWhen(make({ status: 'pending', startsAt: null, ...over }), at(0))
  expect(when({})).toBe('when Bala Iyer accepts')
  expect(when({ startsInMins: 5 })).toBe('5 min after Bala Iyer accepts')
  expect(when({ startsInMins: 5, sentByMe: false })).toBe('5 min after you accept')
  expect(startWhen(make({ status: 'pending', startsInMins: null }), at(-1))).toBe('today, 9:00\u00a0pm')
})

test('an accepted challenge says when its paper opens', () => {
  expect(statusLine(make({}), at(-0.2))).toBe('Accepted. Opens in 12 min')
  expect(statusLine(make({}), at(-1))).toBe('Accepted. Opens today, 9:00\u00a0pm')
  expect(statusLine(make({}), at(-24))).toBe('Accepted. Opens tomorrow, 9:00\u00a0pm')
})

test('the status says who won, declined or ran out of time', () => {
  const line = (over: Partial<Challenge>) => statusLine(make(over), at(30))
  expect(line({ status: 'finished', mine: score(4), theirs: score(3) })).toBe('You won')
  expect(line({ status: 'finished', mine: score(2), theirs: score(3) })).toBe('Bala Iyer won')
  expect(line({ status: 'finished', mine: score(3), theirs: score(3) })).toBe('Draw')
  expect(line({ status: 'declined' })).toBe('Bala Iyer declined')
  expect(line({ status: 'declined', sentByMe: false })).toBe('You declined')
  expect(line({ status: 'expired' })).toBe('Ran out of time')
  expect(line({ status: 'expired', mine: score(3) })).toBe('Bala Iyer didn’t finish in time')
})

test('nearby days are named', () => {
  const now = new Date(2026, 11, 26, 8, 0).getTime()
  expect(dayAndTime(start.toISOString(), now)).toBe('today, 9:00\u00a0pm')
  expect(dayAndTime(new Date(2026, 11, 27, 0, 5).toISOString(), now)).toBe('tomorrow, 12:05\u00a0am')
  expect(dayAndTime(new Date(2027, 0, 2, 9, 30).toISOString(), now)).toBe('Sat, 2 Jan, 9:30\u00a0am')
})
