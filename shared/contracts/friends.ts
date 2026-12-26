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

/** Minutes from the moment a friend accepts to the start. The form offers these, and the server takes no other. */
export const START_DELAYS = [0, 5, 10, 30] as const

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
  /** Minutes from accepting to the start. Null for the older ones, which were sent with a fixed start time. */
  startsInMins: z.number().int().nonnegative().nullable(),
  /** Null until it is accepted, except for the older ones. */
  startsAt: isoTime.nullable(),
  /**
   * Nobody can start after this. A round already under way can still be handed in for three hours. Until a
   * challenge is accepted, this is when it can no longer be.
   */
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
  /** Always sent. Optional only so that the server can tell pages opened before it existed to reload. */
  startsInMins: z.literal(START_DELAYS).optional(),
})
export type ChallengeInput = z.infer<typeof challengeInput>

/** What the site asks for on a timer. */
export const challengeUpdates = z.object({
  /**
   * The server's clock as the reply left. Compare it with the laptop's clock when the reply arrives, and count
   * down by the difference: a laptop can be minutes out.
   */
  now: isoTime,
  /** Every challenge that can still change, and those that ended in about the last day. Latest start first. */
  challenges: z.array(challenge),
  /** How many students wait for an answer to their friend request. */
  friendRequests: z.number().int(),
})
export type ChallengeUpdates = z.infer<typeof challengeUpdates>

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
