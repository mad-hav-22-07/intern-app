import { z } from 'zod'
import { isoTime, person, typedText, uuid } from './common'
import { activity } from './me'

export const friend = person.extend({
  streak: z.number().int(),
  /** Things logged in the last 7 days. */
  weekCount: z.number().int(),
  solved: z.number().int(),
})
export type Friend = z.infer<typeof friend>

export const friendRequest = z.object({ id: uuid, person, createdAt: isoTime })
export type FriendRequest = z.infer<typeof friendRequest>

export const friendsOverview = z.object({
  friends: z.array(friend),
  incoming: z.array(friendRequest),
  outgoing: z.array(friendRequest),
})
export type FriendsOverview = z.infer<typeof friendsOverview>

export const friendRequestInput = z.object({ userId: uuid })

export const relation = z.enum(['none', 'friend', 'incoming', 'outgoing'])
export const personResult = person.extend({ relation })
export type PersonResult = z.infer<typeof personResult>

/** Three characters minimum, so nobody can page through the whole batch. */
export const peopleQuery = z.object({ q: typedText.min(3).max(60) })

/** `week` ranks by `weekCount`, `all` by `solved`. */
export const leaderboardQuery = z.object({ range: z.enum(['week', 'all']).default('week') })
export const leaderboardRow = friend.extend({ rank: z.number().int(), isMe: z.boolean() })
export type LeaderboardRow = z.infer<typeof leaderboardRow>

export const CHALLENGE_STATUSES = ['pending', 'accepted', 'declined', 'finished', 'expired'] as const

export const challengeResult = z
  .object({
    score: z.number().int().nonnegative(),
    total: z.number().int().positive().max(10_000),
    durationSecs: z.number().int().nonnegative().max(86_400),
  })
  .refine((r) => r.score <= r.total, { path: ['score'], message: 'can’t be more than the total' })
export type ChallengeResult = z.infer<typeof challengeResult>

export const challenge = z.object({
  id: uuid,
  opponent: person,
  sentByMe: z.boolean(),
  /** A paper's id from `GET /exams`, or a coding round's from `src/data/`. */
  examId: z.string(),
  startsAt: isoTime,
  /** Nobody can start after this. A round already under way can still be handed in for three hours. */
  closesAt: isoTime,
  status: z.enum(CHALLENGE_STATUSES),
  mine: challengeResult.nullable(),
  /** Hidden until both have finished. */
  theirs: challengeResult.nullable(),
})
export type Challenge = z.infer<typeof challenge>

export const challengeInput = z.object({
  opponentId: uuid,
  examId: z.string().max(80).regex(/^[\w-]+$/),
  startsAt: isoTime,
})
export type ChallengeInput = z.infer<typeof challengeInput>

/** How far back a friend can see your daily counts. */
export const FRIEND_WEEKS = 12

export const friendProfile = friend.extend({
  bestStreak: z.number().int(),
  /** The last `FRIEND_WEEKS` weeks, today included. Days with nothing logged are left out. */
  activity,
  /** Challenges you have both finished, latest first. */
  challenges: z.array(challenge),
})
export type FriendProfile = z.infer<typeof friendProfile>
