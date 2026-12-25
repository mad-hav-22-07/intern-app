import type { Challenge } from '@shared/contracts/friends'
import { stageOf } from './challengeState'

/** What a student is told about. Most pressing first. */
const KINDS = ['start', 'asked', 'accepted', 'result', 'declined'] as const
export type NoticeKind = (typeof KINDS)[number]

/** `key` is the same in every tab, so that each notice is shown once. */
export type Notice = { key: string; kind: NoticeKind; challenge: Challenge }

function kindOf(c: Challenge, now: number, hasEnded: (id: string) => boolean): NoticeKind | null {
  switch (stageOf(c, now)) {
    case 'answer':
      return 'asked'
    case 'upcoming':
      return 'accepted'
    case 'ready':
      return hasEnded(c.id) ? null : 'start'
    case 'past':
      if (c.mine && c.theirs) return 'result'
      return c.status === 'declined' && c.sentByMe ? 'declined' : null
    default:
      return null
  }
}

/** One at most for each challenge. `hasEnded` says whether a coding round is over and only waits to be sent. */
export function noticesOf(challenges: Challenge[], now: number, hasEnded: (id: string) => boolean): Notice[] {
  return challenges
    .flatMap((challenge) => {
      const kind = kindOf(challenge, now, hasEnded)
      return kind ? { key: `${challenge.id}.${kind}`, kind, challenge } : []
    })
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
}

/** The student has something to do: answer it, or start. */
export const needsStudent = ({ kind }: Notice) => kind === 'asked' || kind === 'start'

/** Keys of what this browser has shown on the page, and told through the browser's own notifications. */
type Seen = { shown: string[]; told: string[] }

// By student, for a shared laptop.
const keyOf = (rollNo: string) => `ipd.challenges.${rollNo}`

const read = (rollNo: string): Seen | null => JSON.parse(localStorage.getItem(keyOf(rollNo)) ?? 'null')

const write = (rollNo: string, seen: Seen) => localStorage.setItem(keyOf(rollNo), JSON.stringify(seen))

/** In a browser the student hasn't used before, only what they can still act on is new. */
export function rememberOld(rollNo: string, notices: Notice[]) {
  if (read(rollNo)) return
  const old = notices.filter((n) => !needsStudent(n)).map((n) => n.key)
  write(rollNo, { shown: old, told: old })
}

export function unseen(rollNo: string, by: keyof Seen, notices: Notice[]): Notice[] {
  const seen = read(rollNo)
  // What was on the page needs no notification as well.
  const keys = [...(seen?.shown ?? []), ...(by === 'told' ? (seen?.told ?? []) : [])]
  return notices.filter((n) => !keys.includes(n.key))
}

/** Marks what is new as seen and returns it. `challenges` is everything the server sent: the rest is forgotten. */
export function takeUnseen(rollNo: string, by: keyof Seen, notices: Notice[], challenges: Challenge[]): Notice[] {
  const fresh = unseen(rollNo, by, notices)
  if (!fresh.length) return fresh
  const isCurrent = (key: string) => challenges.some((c) => key.startsWith(c.id))
  const seen = read(rollNo) ?? { shown: [], told: [] }
  write(rollNo, { ...seen, [by]: [...seen[by].filter(isCurrent), ...fresh.map((n) => n.key)] })
  return fresh
}
