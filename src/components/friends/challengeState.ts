import type { Challenge } from '@shared/contracts/friends'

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
  const them = c.opponent.name
  switch (stageOf(c, now)) {
    case 'answer':
      return 'Waiting for your answer'
    case 'sent':
      return `Waiting for ${them} to accept`
    case 'upcoming':
      return `Accepted. Opens ${opensWhen(c.startsAt!, now)}`
    case 'ready':
      return `Open until ${dayAndTime(c.closesAt, now)}`
    case 'waiting':
      return `Waiting for ${them} to finish`
    case 'past':
      return outcome(c)
  }
}

function outcome({ status, mine, theirs, sentByMe, opponent }: Challenge): string {
  if (status === 'declined') return sentByMe ? `${opponent.name} declined` : 'You declined'
  if (mine && theirs) {
    if (mine.score === theirs.score) return 'Draw'
    return mine.score > theirs.score ? 'You won' : `${opponent.name} won`
  }
  return mine ? `${opponent.name} didn’t finish in time` : 'Ran out of time'
}

/** "in 14 min" during the last hour, and the day and time before that. */
export function opensWhen(startsAt: string, now: number): string {
  const minutes = Math.ceil((Date.parse(startsAt) - now) / 60_000)
  return minutes < 60 ? `in ${minutes} min` : dayAndTime(startsAt, now)
}

/** "today, 9:00 pm", or "5 min after Bala accepts" until there is a start time. */
export function startWhen({ startsAt, startsInMins, sentByMe, opponent }: Challenge, now: number): string {
  if (startsAt) return dayAndTime(startsAt, now)
  const accepted = sentByMe ? `${opponent.name} accepts` : 'you accept'
  return startsInMins ? `${startsInMins} min after ${accepted}` : `when ${accepted}`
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
