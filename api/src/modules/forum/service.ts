import { and, count, desc, eq, exists, gte, ilike, inArray, isNull, or, sql } from 'drizzle-orm'
import {
  EXCERPT_MAX,
  type CommentInput,
  type ForumComment,
  type ForumPost,
  type ForumStats,
  type PostEdit,
  type PostInput,
  type PostQuery,
  type ReportedPost,
  type Target,
  type Thread,
  type TopicCounts,
  type TopicId,
  type Vote,
} from '@shared/contracts/forum'
import type { User } from '../../auth'
import type { Db } from '../../db/client'
import { forumComments, forumPosts, forumReports, forumVotes, users } from '../../db/schema'
import { conflict, forbidden, notFound } from '../../errors'
import { DAY_MS, HOUR_MS, limitRows } from '../../limits'

const RANGE_HOURS = { today: 24, week: 24 * 7 }

const POSTS_A_DAY = 10
const COMMENTS_AN_HOUR = 30
const REPORTS_A_DAY = 20
const COMMENTS_A_POST = 200

/** The Data API refuses results over 1 MB. These stay under it however long the text is. */
const COMMENTS_A_READ = 40
const REPORTS_A_READ = 120
const REPORT_EXCERPT = 1000

const startOf = (body: typeof forumPosts.body | typeof forumComments.body, length: number) =>
  sql<string>`left(${body}, ${sql.raw(String(length))})`

/*
 * These two are the only queries that read an author's name. The join skips anonymous and
 * removed rows, so a hidden name never leaves the database.
 */
const selectPosts = (db: Db, me: string, body = sql<string>`${forumPosts.body}`) =>
  db
    .select({
      id: forumPosts.id,
      title: forumPosts.title,
      body,
      topic: forumPosts.topic,
      flair: forumPosts.flair,
      author: { name: users.name, rollNo: users.rollNo },
      isMine: sql<boolean>`${eq(forumPosts.authorId, me)}`,
      pinned: forumPosts.pinned,
      score: forumPosts.score,
      myVote: forumVotes.value,
      myReport: forumReports.id,
      commentCount: forumPosts.commentCount,
      acceptedCommentId: forumPosts.acceptedCommentId,
      createdAt: forumPosts.createdAt,
      editedAt: forumPosts.editedAt,
    })
    .from(forumPosts)
    .leftJoin(users, and(eq(users.id, forumPosts.authorId), eq(forumPosts.isAnonymous, false)))
    .leftJoin(forumVotes, and(eq(forumVotes.postId, forumPosts.id), eq(forumVotes.userId, me)))
    .leftJoin(forumReports, and(eq(forumReports.postId, forumPosts.id), eq(forumReports.userId, me)))

const selectComments = (db: Db, me: string, body = sql<string>`${forumComments.body}`) =>
  db
    .select({
      id: forumComments.id,
      postId: forumComments.postId,
      parentId: forumComments.parentId,
      body,
      author: { name: users.name, rollNo: users.rollNo },
      isMine: sql<boolean>`${and(eq(forumComments.authorId, me), eq(forumComments.deleted, false))}`,
      score: forumComments.score,
      myVote: forumVotes.value,
      myReport: forumReports.id,
      createdAt: forumComments.createdAt,
      editedAt: forumComments.editedAt,
      deleted: forumComments.deleted,
    })
    .from(forumComments)
    .leftJoin(
      users,
      and(
        eq(users.id, forumComments.authorId),
        eq(forumComments.isAnonymous, false),
        eq(forumComments.deleted, false),
      ),
    )
    .leftJoin(forumVotes, and(eq(forumVotes.commentId, forumComments.id), eq(forumVotes.userId, me)))
    .leftJoin(forumReports, and(eq(forumReports.commentId, forumComments.id), eq(forumReports.userId, me)))

type Row = { myVote: number | null; myReport: string | null; createdAt: Date; editedAt: Date | null }

const toResponse = <R extends Row>({ myReport, ...row }: R) => ({
  ...row,
  myVote: (row.myVote ?? 0) as Vote,
  reportedByMe: myReport !== null,
  createdAt: row.createdAt.toISOString(),
  editedAt: row.editedAt?.toISOString() ?? null,
})

const toPost = (row: Awaited<ReturnType<typeof selectPosts>>[number]): ForumPost => ({
  ...toResponse(row),
  topic: row.topic as TopicId,
})

async function getPost(db: Db, me: string, id: string): Promise<ForumPost> {
  const [row] = await selectPosts(db, me).where(eq(forumPosts.id, id))
  if (!row) throw notFound('Post')
  return toPost(row)
}

async function getComment(db: Db, me: string, id: string): Promise<ForumComment> {
  const [row] = await selectComments(db, me).where(eq(forumComments.id, id))
  if (!row) throw notFound('Comment')
  return toResponse(row)
}

export async function listPosts(db: Db, me: string, query: PostQuery): Promise<ForumPost[]> {
  // Fresh posts sink as they age, so five votes today can beat forty last week.
  // `float8`, because the same power in exact decimals takes far longer.
  const hot = sql`${forumPosts.score} / power(extract(epoch from now() - ${forumPosts.createdAt})::float8 / 3600 + 2, 1.5)`
  const rank = { hot: [desc(hot)], top: [desc(forumPosts.score)], new: [] }[query.sort]
  const order = [desc(forumPosts.pinned), ...rank, desc(forumPosts.createdAt), forumPosts.id]

  // Full-text search only matches whole words. The title match finds "Optiv" while it is being typed.
  const words = query.q.split(/\s+/).map((word) => `%${word.replace(/[\\%_]/g, '\\$&')}%`)
  const matches = or(
    sql`${forumPosts.search} @@ websearch_to_tsquery('english', ${query.q})`,
    and(...words.map((word) => ilike(forumPosts.title, word))),
  )

  // Picked before the joins, so that authors, votes and reports are looked up for these posts only.
  const picked = db
    .select({ id: forumPosts.id })
    .from(forumPosts)
    .where(
      and(
        query.topic === 'all' ? undefined : eq(forumPosts.topic, query.topic),
        query.range === 'all'
          ? undefined
          : gte(forumPosts.createdAt, new Date(Date.now() - RANGE_HOURS[query.range] * 3_600_000)),
        query.q ? matches : undefined,
      ),
    )
    .orderBy(...order)
    .limit(query.limit)
  const rows = await selectPosts(db, me, startOf(forumPosts.body, EXCERPT_MAX))
    .where(inArray(forumPosts.id, picked))
    .orderBy(...order)
  return rows.map(toPost)
}

export async function topicCounts(db: Db): Promise<TopicCounts> {
  const rows = await db.select({ topic: forumPosts.topic, posts: count() }).from(forumPosts).groupBy(forumPosts.topic)
  return Object.fromEntries(rows.map((r) => [r.topic, r.posts]))
}

export async function forumStats(db: Db, me: string): Promise<ForumStats> {
  const karma = (score: typeof forumPosts.score | typeof forumComments.score) =>
    sql`coalesce(sum(${score}), 0)`.mapWith(Number)
  const [[posts], [comments]] = await Promise.all([
    db.select({ count: count(), karma: karma(forumPosts.score) }).from(forumPosts).where(eq(forumPosts.authorId, me)),
    db
      .select({ count: count(), karma: karma(forumComments.score) })
      .from(forumComments)
      .where(and(eq(forumComments.authorId, me), eq(forumComments.deleted, false))),
  ])
  return { posts: posts.count, comments: comments.count, karma: posts.karma + comments.karma }
}

export async function getThread(db: Db, me: string, id: string): Promise<Thread> {
  const read = (part: number) =>
    selectComments(db, me)
      .where(eq(forumComments.postId, id))
      .orderBy(forumComments.createdAt, forumComments.id)
      .limit(COMMENTS_A_READ)
      .offset(part * COMMENTS_A_READ)
  const [post, first] = await Promise.all([getPost(db, me, id), read(0)])
  const parts = Math.ceil(post.commentCount / COMMENTS_A_READ)
  const rest = await Promise.all(Array.from({ length: parts - 1 }, (_, i) => read(i + 1)))
  return { post, comments: [first, ...rest].flat().map(toResponse) }
}

export async function createPost(db: Db, me: string, input: PostInput): Promise<ForumPost> {
  const id = await db.transaction(async (tx) => {
    const [post] = await tx
      .insert(forumPosts)
      .values({ ...input, authorId: me })
      .returning({ id: forumPosts.id })
    await limitRows(tx, me, {
      table: forumPosts,
      mine: and(eq(forumPosts.authorId, me), gte(forumPosts.createdAt, new Date(Date.now() - DAY_MS))),
      max: POSTS_A_DAY,
      message: `You can post ${POSTS_A_DAY} times in 24 hours. Try again tomorrow.`,
    })
    return post.id
  })
  return getPost(db, me, id)
}

export async function editPost(db: Db, me: string, id: string, input: PostEdit): Promise<ForumPost> {
  const edited = await db
    .update(forumPosts)
    .set({ ...input, editedAt: new Date() })
    .where(and(eq(forumPosts.id, id), eq(forumPosts.authorId, me)))
    .returning({ id: forumPosts.id })
  if (!edited.length) throw notFound('Your post was')
  return getPost(db, me, id)
}

export async function deletePost(db: Db, user: User, id: string): Promise<void> {
  const deleted = await db
    .delete(forumPosts)
    .where(and(eq(forumPosts.id, id), user.isAdmin ? undefined : eq(forumPosts.authorId, user.id)))
    .returning({ id: forumPosts.id })
  if (!deleted.length) throw notFound('Post')
}

export async function acceptAnswer(db: Db, me: string, postId: string, commentId: string | null): Promise<void> {
  const answer =
    commentId === null
      ? undefined
      : exists(
          db
            .select({ id: forumComments.id })
            .from(forumComments)
            .where(
              and(
                eq(forumComments.id, commentId),
                eq(forumComments.postId, postId),
                eq(forumComments.deleted, false),
              ),
            ),
        )
  const accepted = await db
    .update(forumPosts)
    .set({ acceptedCommentId: commentId })
    .where(and(eq(forumPosts.id, postId), eq(forumPosts.authorId, me), answer))
    .returning({ id: forumPosts.id })
  if (!accepted.length) throw forbidden('Only the author can accept an answer, and only from the comments on that post.')
}

export async function createComment(db: Db, me: string, postId: string, input: CommentInput): Promise<ForumComment> {
  const id = await db.transaction(async (tx) => {
    // Counting first locks the post, so a delete can't remove the parent while this reply is added.
    const [post] = await tx
      .update(forumPosts)
      .set({ commentCount: sql`${forumPosts.commentCount} + 1` })
      .where(eq(forumPosts.id, postId))
      .returning({ commentCount: forumPosts.commentCount })
    if (!post) throw notFound('Post')
    if (post.commentCount > COMMENTS_A_POST) {
      throw conflict(`This post has reached ${COMMENTS_A_POST} comments. Start a new post to carry on.`)
    }

    if (input.parentId) {
      const [parent] = await tx
        .select({ id: forumComments.id })
        .from(forumComments)
        .where(and(eq(forumComments.id, input.parentId), eq(forumComments.postId, postId)))
      if (!parent) throw notFound('The comment you replied to was')
    }
    const [comment] = await tx
      .insert(forumComments)
      .values({ ...input, postId, authorId: me })
      .returning({ id: forumComments.id })
    await limitRows(tx, me, {
      table: forumComments,
      mine: and(eq(forumComments.authorId, me), gte(forumComments.createdAt, new Date(Date.now() - HOUR_MS))),
      max: COMMENTS_AN_HOUR,
      message: `You can comment ${COMMENTS_AN_HOUR} times an hour. Try again later.`,
    })
    return comment.id
  })
  return getComment(db, me, id)
}

export async function editComment(db: Db, me: string, id: string, body: string): Promise<ForumComment> {
  const edited = await db
    .update(forumComments)
    .set({ body, editedAt: new Date() })
    .where(and(eq(forumComments.id, id), eq(forumComments.authorId, me), eq(forumComments.deleted, false)))
    .returning({ id: forumComments.id })
  if (!edited.length) throw notFound('Comment')
  return getComment(db, me, id)
}

export async function deleteComment(db: Db, user: User, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [comment] = await tx
      .select({ postId: forumComments.postId })
      .from(forumComments)
      .innerJoin(forumPosts, eq(forumPosts.id, forumComments.postId))
      .where(
        and(
          eq(forumComments.id, id),
          eq(forumComments.deleted, false),
          user.isAdmin ? undefined : eq(forumComments.authorId, user.id),
        ),
      )
      .for('update', { of: forumPosts })
    if (!comment) throw notFound('Comment')

    const [reply] = await tx
      .select({ id: forumComments.id })
      .from(forumComments)
      .where(eq(forumComments.parentId, id))
      .limit(1)
    if (reply) {
      await tx.update(forumComments).set({ body: '', deleted: true, editedAt: null }).where(eq(forumComments.id, id))
      await tx.update(forumPosts).set({ acceptedCommentId: null }).where(eq(forumPosts.acceptedCommentId, id))
      return
    }
    const deleted = await tx.delete(forumComments).where(eq(forumComments.id, id)).returning({ id: forumComments.id })
    if (!deleted.length) throw notFound('Comment')
    await tx
      .update(forumPosts)
      .set({ commentCount: sql`${forumPosts.commentCount} - 1` })
      .where(eq(forumPosts.id, comment.postId))
  })
}

/** Locks the target too, so two votes on the same thing take turns. */
async function lockTarget(tx: Db, { kind, id }: Target): Promise<void> {
  const [row] =
    kind === 'post'
      ? await tx.select({ id: forumPosts.id }).from(forumPosts).where(eq(forumPosts.id, id)).for('update')
      : await tx
          .select({ id: forumComments.id })
          .from(forumComments)
          .where(and(eq(forumComments.id, id), eq(forumComments.deleted, false)))
          .for('update')
  if (!row) throw notFound(kind === 'post' ? 'Post' : 'Comment')
}

export async function castVote(db: Db, me: string, target: Target, value: Vote): Promise<number> {
  const isPost = target.kind === 'post'
  const table = isPost ? forumPosts : forumComments

  return db.transaction(async (tx) => {
    await lockTarget(tx, target)
    const [old] = await tx
      .delete(forumVotes)
      .where(and(eq(forumVotes.userId, me), eq(isPost ? forumVotes.postId : forumVotes.commentId, target.id)))
      .returning({ value: forumVotes.value })
    if (value !== 0) {
      await tx.insert(forumVotes).values({ userId: me, value, [isPost ? 'postId' : 'commentId']: target.id })
    }
    const [{ score }] = await tx
      .update(table)
      .set({ score: sql`${table.score} + ${value - (old?.value ?? 0)}` })
      .where(eq(table.id, target.id))
      .returning({ score: table.score })
    return score
  })
}

export async function report(db: Db, me: string, target: Target, reason: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockTarget(tx, target)
    await tx
      .insert(forumReports)
      .values({ userId: me, reason, [target.kind === 'post' ? 'postId' : 'commentId']: target.id })
      .onConflictDoNothing()
    await limitRows(tx, me, {
      table: forumReports,
      mine: and(eq(forumReports.userId, me), gte(forumReports.createdAt, new Date(Date.now() - DAY_MS))),
      max: REPORTS_A_DAY,
      message: `You can report ${REPORTS_A_DAY} times in 24 hours. Try again tomorrow.`,
    })
  })
}

export async function openReports(db: Db, me: string): Promise<ReportedPost[]> {
  const reports = await db
    .select({ postId: forumReports.postId, commentId: forumReports.commentId, reason: forumReports.reason })
    .from(forumReports)
    .where(isNull(forumReports.dismissedAt))
    .orderBy(forumReports.createdAt)
    .limit(REPORTS_A_READ)
  const tally = (on: typeof reports) => ({ reportCount: on.length, reasons: on.map((r) => r.reason) })

  const commentIds = [...new Set(reports.flatMap((r) => r.commentId ?? []))]
  const comments = commentIds.length
    ? await selectComments(db, me, startOf(forumComments.body, REPORT_EXCERPT)).where(and(inArray(forumComments.id, commentIds), eq(forumComments.deleted, false)))
    : []
  const postIds = [...new Set([...reports.flatMap((r) => r.postId ?? []), ...comments.map((c) => c.postId)])]
  const posts = postIds.length
    ? await selectPosts(db, me, startOf(forumPosts.body, REPORT_EXCERPT)).where(inArray(forumPosts.id, postIds))
    : []

  const queue = posts.map((post) => ({
    post: toPost(post),
    ...tally(reports.filter((r) => r.postId === post.id)),
    comments: comments
      .filter((c) => c.postId === post.id)
      .map((c) => ({ comment: toResponse(c), ...tally(reports.filter((r) => r.commentId === c.id)) })),
  }))
  const total = (p: ReportedPost) => p.comments.reduce((n, c) => n + c.reportCount, p.reportCount)
  return queue.sort((a, b) => total(b) - total(a))
}

/** Keeps the post and its comments, and clears their open reports. */
export async function dismissReports(db: Db, postId: string): Promise<void> {
  const itsComments = db
    .select({ id: forumComments.id })
    .from(forumComments)
    .where(eq(forumComments.postId, postId))
  await db
    .update(forumReports)
    .set({ dismissedAt: new Date() })
    .where(
      and(
        isNull(forumReports.dismissedAt),
        or(eq(forumReports.postId, postId), inArray(forumReports.commentId, itsComments)),
      ),
    )
}
