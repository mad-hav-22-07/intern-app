import { and, count, eq, inArray, not, or, type SQL } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { shiftDay } from '@shared/streak'
import { indiaDay } from '../../api/src/day'
import type { Db } from '../../api/src/db/client'
import {
  activityDays,
  aiUsage,
  attempts,
  challengeResults,
  challenges,
  forumComments,
  forumPosts,
  forumReports,
  forumVotes,
  friendships,
  interviews,
  peopleSearches,
  progressItems,
  users,
} from '../../api/src/db/schema'
import { TESTERS, type TesterName } from '../testers/people'

const NAMES = Object.keys(TESTERS) as TesterName[]
const ROLLS = NAMES.map((who) => TESTERS[who].roll.toUpperCase())

/** Gives the testers the past days that `npm run testers` gives them, and makes Divya an admin. */
export async function addPast(db: Db, ids: Record<TesterName, string>) {
  const today = indiaDay()
  const days = NAMES.flatMap((who) =>
    Object.entries(TESTERS[who].past).map(([ago, count]) => ({ userId: ids[who], day: shiftDay(today, -Number(ago)), count })),
  )
  await db.insert(activityDays).values(days)
  await db.update(users).set({ isAdmin: true }).where(eq(users.id, ids.divya))
}

/** Not Drizzle's own `$count`, which the live database's driver doesn't have. */
export async function countRows(db: Db, table: PgTable, where?: SQL): Promise<number> {
  const [{ rows }] = await db.select({ rows: count() }).from(table).where(where)
  return rows
}

export type Removal =
  | { removed: Record<string, number> }
  /** Somebody else's rows hang off the testers' ones, so nothing was removed. */
  | { keptFor: string }

/**
 * Removes these students and everything of theirs, and no other row. An id counts only if its row also has
 * a tester's roll number. Deleting a post takes the answers to it along, so if another student has written
 * one, nothing is removed.
 */
export function removeRows(db: Db, ids: string[]): Promise<Removal> {
  return db.transaction(async (tx) => {
    const found = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(inArray(users.id, ids), inArray(users.rollNo, ROLLS)))
      .for('update')
    const ours = found.map((row) => row.id)
    if (!ours.length) return { removed: {} }

    // Locked, so nobody can answer one between the check below and the delete.
    const posts = (await tx.select({ id: forumPosts.id }).from(forumPosts).where(inArray(forumPosts.authorId, ours)).for('update')).map((p) => p.id)
    const comments = (await tx.select({ id: forumComments.id }).from(forumComments).where(inArray(forumComments.authorId, ours)).for('update')).map((c) => c.id)
    const games = (
      await tx
        .select({ id: challenges.id })
        .from(challenges)
        .where(or(inArray(challenges.challengerId, ours), inArray(challenges.opponentId, ours)))
        .for('update')
    ).map((c) => c.id)

    const others = {
      'an answer or comment': await countRows(
        tx,
        forumComments,
        and(not(inArray(forumComments.authorId, ours)), or(inArray(forumComments.postId, posts), inArray(forumComments.parentId, comments))),
      ),
      'an accepted answer': await countRows(tx, forumPosts, and(not(inArray(forumPosts.authorId, ours)), inArray(forumPosts.acceptedCommentId, comments))),
      'a vote': await countRows(
        tx,
        forumVotes,
        and(not(inArray(forumVotes.userId, ours)), or(inArray(forumVotes.postId, posts), inArray(forumVotes.commentId, comments))),
      ),
      'a report': await countRows(
        tx,
        forumReports,
        and(not(inArray(forumReports.userId, ours)), or(inArray(forumReports.postId, posts), inArray(forumReports.commentId, comments))),
      ),
      'a friendship or friend request': await countRows(
        tx,
        friendships,
        or(
          and(inArray(friendships.addresseeId, ours), not(inArray(friendships.requesterId, ours))),
          and(inArray(friendships.requesterId, ours), not(inArray(friendships.addresseeId, ours))),
        ),
      ),
      'a challenge': await countRows(
        tx,
        challenges,
        and(inArray(challenges.id, games), or(not(inArray(challenges.challengerId, ours)), not(inArray(challenges.opponentId, ours)))),
      ),
    }
    const keptFor = Object.entries(others).find(([, rows]) => rows)?.[0]
    if (keptFor) {
      await tx.update(users).set({ isAdmin: false }).where(inArray(users.id, ours))
      return { keptFor }
    }

    const removed = {
      students: ours.length,
      'days of activity': await countRows(tx, activityDays, inArray(activityDays.userId, ours)),
      ticks: await countRows(tx, progressItems, inArray(progressItems.userId, ours)),
      'forum posts': posts.length,
      'forum comments': comments.length,
      votes: await countRows(tx, forumVotes, inArray(forumVotes.userId, ours)),
      reports: await countRows(tx, forumReports, inArray(forumReports.userId, ours)),
      'friendships and requests': await countRows(tx, friendships, inArray(friendships.requesterId, ours)),
      challenges: games.length,
      'challenge results': await countRows(tx, challengeResults, inArray(challengeResults.userId, ours)),
      'finished papers': await countRows(tx, attempts, inArray(attempts.userId, ours)),
      'mock interviews': await countRows(tx, interviews, inArray(interviews.userId, ours)),
      'counts of AI questions': await countRows(tx, aiUsage, inArray(aiUsage.userId, ours)),
      'counts of searches': await countRows(tx, peopleSearches, inArray(peopleSearches.userId, ours)),
    }
    // The tables above all point at `users`, so Postgres removes their rows with it.
    await tx.delete(users).where(inArray(users.id, ours))
    return { removed }
  })
}
