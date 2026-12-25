import { beforeEach, expect, test } from 'vitest'
import type { Challenge } from '@shared/contracts/friends'
import { needsStudent, noticesOf, rememberOld, takeUnseen, unseen } from './notices'

const NOW = Date.parse('2026-12-25T10:00:00Z')
const at = (mins: number) => new Date(NOW + mins * 60_000).toISOString()
const score = { score: 3, total: 5, durationSecs: 60 }

const challenge = (id: string, part: Partial<Challenge>): Challenge => ({
  id,
  opponent: { id: 'b', name: 'Bala Iyer', rollNo: 'ZZ24B102', branch: '', targetRoles: [] },
  sentByMe: false,
  examId: 'e4',
  startsInMins: 5,
  startsAt: null,
  closesAt: at(1440),
  status: 'pending',
  mine: null,
  theirs: null,
  ...part,
})
const accepted = { status: 'accepted', sentByMe: true } as const
const kinds = (challenges: Challenge[], hasEnded = () => false) => noticesOf(challenges, NOW, hasEnded).map((n) => n.kind)

beforeEach(() => localStorage.clear())

test('says something only when there is news for this student', () => {
  expect(kinds([challenge('c', {})])).toEqual(['asked'])
  expect(kinds([challenge('c', { sentByMe: true })])).toEqual([])
  expect(kinds([challenge('c', { ...accepted, startsAt: at(5) })])).toEqual(['accepted'])
  expect(kinds([challenge('c', { ...accepted, startsAt: at(0) })])).toEqual(['start'])
  expect(kinds([challenge('c', { ...accepted, startsAt: at(-9), mine: score })])).toEqual([])
  expect(kinds([challenge('c', { status: 'finished', startsAt: at(-9), mine: score, theirs: score })])).toEqual(['result'])
  expect(kinds([challenge('c', { status: 'declined', sentByMe: true })])).toEqual(['declined'])
  expect(kinds([challenge('c', { status: 'declined' })])).toEqual([])
  expect(kinds([challenge('c', { status: 'expired', closesAt: at(-1) })])).toEqual([])
})

test('an older challenge with a fixed start is announced while pending, and again when it starts', () => {
  const old = challenge('c', { startsInMins: null, startsAt: at(60) })
  expect(kinds([old])).toEqual(['asked'])
  expect(noticesOf([{ ...old, status: 'accepted' }], NOW + 60 * 60_000, () => false)[0].kind).toBe('start')
})

test('a coding round that is over and only waits to be sent can’t be started again', () => {
  expect(kinds([challenge('c', { ...accepted, startsAt: at(-9) })], () => true)).toEqual([])
})

test('in a browser the student hasn’t used before, only what they can still act on is new', () => {
  const all = [
    challenge('ask', {}),
    challenge('go', { ...accepted, startsAt: at(-1) }),
    challenge('soon', { ...accepted, startsAt: at(3) }),
    challenge('over', { status: 'finished', startsAt: at(-99), mine: score, theirs: score }),
    challenge('no', { status: 'declined', sentByMe: true }),
  ]
  const notices = noticesOf(all, NOW, () => false)
  rememberOld('ZZ24B101', notices)
  expect(unseen('ZZ24B101', 'shown', notices).map((n) => n.key)).toEqual(['go.start', 'ask.asked'])
  expect(unseen('ZZ24B101', 'shown', notices).every(needsStudent)).toBe(true)
})

test('each notice is taken once per student, and one seen on the page needs no notification', () => {
  const all = [challenge('one', {}), challenge('two', {})]
  const notices = noticesOf(all, NOW, () => false)
  rememberOld('ZZ24B101', [])
  expect(takeUnseen('ZZ24B101', 'told', notices.slice(0, 1), all)).toHaveLength(1)
  expect(takeUnseen('ZZ24B101', 'told', notices, all).map((n) => n.key)).toEqual(['two.asked'])
  expect(takeUnseen('ZZ24B101', 'shown', notices, all)).toHaveLength(2)
  expect(takeUnseen('ZZ24B101', 'shown', notices, all)).toEqual([])
  expect(unseen('ZZ24B101', 'told', notices)).toEqual([])
  expect(unseen('ZZ24B102', 'shown', notices)).toHaveLength(2)

  // A day later the server no longer sends them, and nothing piles up in the browser.
  const next = [challenge('three', {})]
  takeUnseen('ZZ24B101', 'shown', noticesOf(next, NOW, () => false), next)
  expect(JSON.parse(localStorage.getItem('ipd.challenges.ZZ24B101')!).shown).toEqual(['three.asked'])
})
