import type { Challenge } from '@shared/contracts/friends'
import { clock } from '@/lib/time'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

/** Where a challenge stands for the person looking at it. */
export type Stage = 'answer' | 'sent' | 'upcoming' | 'ready' | 'waiting' | 'past'

export function stageOf(c: Challenge, now: number): Stage {
  if (now >= Date.parse(c.closesAt)) return 'past'
  if (c.status === 'pending') return c.sentByMe ? 'sent' : 'answer'
  if (c.status !== 'accepted') return 'past'
  if (c.mine) return 'waiting'
  return c.startsAt && now >= Date.parse(c.startsAt) ? 'ready' : 'upcoming'
}

export function statusLine(c: Challenge, now: number): string {
  switch (stageOf(c, now)) {
    case 'answer':
    case 'sent':
    case 'upcoming':
      return startLine(c, now)
    case 'ready':
      return 'You can start now'
    case 'waiting':
      return `Waiting for ${c.opponent.name} to finish`
    case 'past':
      return outcome(c)
  }
}

/** "Starts 5 min after Bala accepts" · "Starts in 4:32" · "Starts today, 9:00 pm" for the older ones, with a fixed time. */
export function startLine({ status, startsAt, startsInMins, sentByMe, opponent }: Challenge, now: number): string {
  if (!startsAt) {
    const accepted = sentByMe ? `${opponent.name} accepts` : 'you accept'
    return startsInMins ? `Starts ${startsInMins} min after ${accepted}` : `Starts when ${accepted}`
  }
  const time = dayAndTime(startsAt, now)
  if (Date.parse(startsAt) <= now) return `Started ${time}`
  if (status === 'pending' || !isSoon(startsAt, now)) return `Starts ${time}`
  const soon = `in ${countdown(startsAt, now)}`
  return startsInMins === null ? `Starts ${time}, ${soon}` : `Starts ${soon}`
}

/** "4:32" */
export const countdown = (iso: string, now: number) => clock(Math.max(0, Math.ceil((Date.parse(iso) - now) / 1000)))

/** Whether to count down to it. The older ones can start days later. */
export const isSoon = (startsAt: string, now: number) => Date.parse(startsAt) - now <= HOUR_MS

/** How long is left to accept it or to start. */
export function timeLimit(c: Challenge, now: number): string | null {
  switch (stageOf(c, now)) {
    case 'answer':
    case 'sent':
      return `Runs out in ${timeLeft(c.closesAt, now)}`
    case 'ready':
      return `${timeLeft(c.closesAt, now)} left to start`
    default:
      return null
  }
}

/** "23 h 58 min" · "40 min" */
export function timeLeft(iso: string, now: number): string {
  const minutes = Math.max(1, Math.ceil((Date.parse(iso) - now) / MINUTE_MS))
  const hours = Math.floor(minutes / 60)
  return [hours && `${hours}\u00a0h`, minutes % 60 && `${minutes % 60}\u00a0min`].filter(Boolean).join(' ')
}

function outcome({ status, startsAt, startsInMins, mine, theirs, sentByMe, opponent }: Challenge): string {
  if (status === 'declined') return sentByMe ? `${opponent.name} declined` : 'You declined'
  if (!startsAt) return `${sentByMe ? opponent.name : 'You'} didn’t accept in time`
  if (mine && theirs) {
    if (mine.score === theirs.score) return 'Draw'
    return mine.score > theirs.score ? 'You won' : `${opponent.name} won`
  }
  if (mine) return `${opponent.name} didn’t finish in time`
  // One with a fixed time looks the same whether or not it was ever accepted.
  return startsInMins === null ? 'Ran out of time' : 'You didn’t take it in time'
}

/** "today, 9:00 pm" · "Sat, 2 Jan, 9:30 am" */
export function dayAndTime(iso: string, now: number): string {
  const at = new Date(iso)
  const time = at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).replace(/\s/, '\u00a0')
  const midnight = (t: Date) => new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()
  const days = Math.round((midnight(at) - midnight(new Date(now))) / 86_400_000)
  const day =
    days === 0
      ? 'today'
      : days === 1
        ? 'tomorrow'
        : at.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
  return `${day}, ${time}`
}
