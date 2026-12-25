import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { RoundProblem } from '@shared/contracts/attempts'
import type { Company } from '@shared/contracts/bluebook'
import type { RoleId } from '@shared/contracts/common'
import type { ExamReview } from '@shared/contracts/exams'

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' })
const time = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })
const createdAt = () => time('created_at').notNull().defaultNow()

export const users = pgTable('users', {
  /** The Cognito user id, so a token maps straight to a row. */
  id: uuid('id').primaryKey(),
  email: text('email').notNull().unique(),
  rollNo: text('roll_no').notNull().unique(),
  name: text('name').notNull(),
  branch: text('branch').notNull().default(''),
  year: text('year').notNull().default(''),
  cgpa: text('cgpa').notNull().default(''),
  targetRoles: jsonb('target_roles').$type<RoleId[]>().notNull().default([]),
  dailyGoal: integer('daily_goal').notNull().default(3),
  /** Set by hand in SQL. No route may write it. */
  isAdmin: boolean('is_admin').notNull().default(false),
  createdAt: createdAt(),
  updatedAt: time('updated_at').notNull().defaultNow(),
})

const userId = () =>
  uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

export const progressItems = pgTable(
  'progress_items',
  {
    userId: userId(),
    kind: text('kind').notNull(),
    itemId: text('item_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.itemId] })],
)

export const activityDays = pgTable(
  'activity_days',
  {
    userId: userId(),
    day: date('day', { mode: 'string' }).notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    check('activity_days_count_ok', sql`${t.count} >= 0`),
  ],
)

export const forumPosts = pgTable(
  'forum_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isAnonymous: boolean('is_anonymous').notNull().default(false),
    title: text('title').notNull(),
    body: text('body').notNull(),
    topic: text('topic').notNull(),
    flair: text('flair').notNull(),
    pinned: boolean('pinned').notNull().default(false),
    score: integer('score').notNull().default(0),
    commentCount: integer('comment_count').notNull().default(0),
    acceptedCommentId: uuid('accepted_comment_id').references(
      (): AnyPgColumn => forumComments.id,
      { onDelete: 'set null' },
    ),
    createdAt: createdAt(),
    editedAt: time('edited_at'),
    search: tsvector('search').generatedAlwaysAs(
      sql`setweight(to_tsvector('english', title), 'A') || setweight(to_tsvector('english', body), 'B')`,
    ),
  },
  (t) => [
    index('forum_posts_created_idx').on(t.createdAt.desc()),
    index('forum_posts_topic_idx').on(t.topic, t.createdAt.desc()),
    index('forum_posts_search_idx').using('gin', t.search),
    index('forum_posts_author_idx').on(t.authorId, t.createdAt),
    index('forum_posts_accepted_idx').on(t.acceptedCommentId),
  ],
)

export const forumComments = pgTable(
  'forum_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => forumPosts.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id').references((): AnyPgColumn => forumComments.id, {
      onDelete: 'cascade',
    }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isAnonymous: boolean('is_anonymous').notNull().default(false),
    body: text('body').notNull(),
    score: integer('score').notNull().default(0),
    deleted: boolean('deleted').notNull().default(false),
    createdAt: createdAt(),
    editedAt: time('edited_at'),
  },
  (t) => [
    index('forum_comments_post_idx').on(t.postId, t.createdAt),
    index('forum_comments_parent_idx').on(t.parentId),
    index('forum_comments_author_idx').on(t.authorId, t.createdAt),
  ],
)

const postTarget = () =>
  uuid('post_id').references(() => forumPosts.id, { onDelete: 'cascade' })
const commentTarget = () =>
  uuid('comment_id').references(() => forumComments.id, { onDelete: 'cascade' })

export const forumVotes = pgTable(
  'forum_votes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    postId: postTarget(),
    commentId: commentTarget(),
    value: smallint('value').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('forum_votes_post_uniq').on(t.userId, t.postId),
    uniqueIndex('forum_votes_comment_uniq').on(t.userId, t.commentId),
    // Deleting a post or a comment looks its votes and reports up by these.
    index('forum_votes_post_idx').on(t.postId),
    index('forum_votes_comment_idx').on(t.commentId),
    check('forum_votes_one_target', sql`num_nonnulls(${t.postId}, ${t.commentId}) = 1`),
    check('forum_votes_value_ok', sql`${t.value} in (-1, 1)`),
  ],
)

export const forumReports = pgTable(
  'forum_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    postId: postTarget(),
    commentId: commentTarget(),
    reason: text('reason').notNull().default('other'),
    /** Set when an admin has looked at it and kept the post. */
    dismissedAt: time('dismissed_at'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('forum_reports_post_uniq').on(t.userId, t.postId),
    uniqueIndex('forum_reports_comment_uniq').on(t.userId, t.commentId),
    index('forum_reports_post_idx').on(t.postId),
    index('forum_reports_comment_idx').on(t.commentId),
    check('forum_reports_one_target', sql`num_nonnulls(${t.postId}, ${t.commentId}) = 1`),
  ],
)

export const friendships = pgTable(
  'friendships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requesterId: uuid('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    addresseeId: uuid('addressee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').$type<'pending' | 'accepted'>().notNull().default('pending'),
    createdAt: createdAt(),
    acceptedAt: time('accepted_at'),
  },
  (t) => [
    // One row per pair, whoever asked first.
    uniqueIndex('friendships_pair_uniq').on(
      sql`least(${t.requesterId}, ${t.addresseeId})`,
      sql`greatest(${t.requesterId}, ${t.addresseeId})`,
    ),
    index('friendships_addressee_idx').on(t.addresseeId),
    index('friendships_requester_idx').on(t.requesterId),
    check('friendships_not_self', sql`${t.requesterId} <> ${t.addresseeId}`),
    check('friendships_status_ok', sql`${t.status} in ('pending', 'accepted')`),
  ],
)

export const challenges = pgTable(
  'challenges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    challengerId: uuid('challenger_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    opponentId: uuid('opponent_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    examId: text('exam_id').notNull(),
    /** Until a friend accepts, this is when it was sent, so either way the challenge closes 24 hours after it. */
    startsAt: time('starts_at').notNull(),
    /** Null in rows from when the sender picked a fixed time. Accepting one of those leaves `startsAt` alone. */
    startsInMins: integer('starts_in_mins'),
    status: text('status').$type<'pending' | 'accepted' | 'declined'>().notNull().default('pending'),
    createdAt: createdAt(),
  },
  (t) => [
    index('challenges_challenger_idx').on(t.challengerId),
    index('challenges_opponent_idx').on(t.opponentId),
    check('challenges_not_self', sql`${t.challengerId} <> ${t.opponentId}`),
  ],
)

export const challengeResults = pgTable(
  'challenge_results',
  {
    challengeId: uuid('challenge_id')
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    userId: userId(),
    score: integer('score').notNull(),
    total: integer('total').notNull(),
    durationSecs: integer('duration_secs').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.challengeId, t.userId] })],
)

/** Finished papers and coding rounds, with everything needed to show them again after the questions change. */
export const attempts = pgTable(
  'attempts',
  {
    userId: userId(),
    /**
     * The challenge's id, the seed of a paper taken alone, or an id the browser made for a round taken alone.
     * Both students in a challenge have a row with the same one.
     */
    id: uuid('id').notNull(),
    kind: text('kind').$type<'mcq' | 'coding'>().notNull(),
    paperId: text('paper_id').notNull(),
    title: text('title').notNull(),
    role: text('role').$type<RoleId>().notNull(),
    minutes: integer('minutes').notNull(),
    score: integer('score').notNull(),
    total: integer('total').notNull(),
    durationSecs: integer('duration_secs').notNull(),
    /** Too big to read whole on Aurora, where a row may hold 64 KB. `getAttempt` reads one item per row. */
    items: jsonb('items').$type<ExamReview[] | RoundProblem[]>().notNull(),
    finishedAt: time('finished_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    check('attempts_kind_ok', sql`${t.kind} in ('mcq', 'coding')`),
  ],
)

export const competitions = pgTable(
  'competitions',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    org: text('org').notNull(),
    source: text('source').notNull(),
    roles: jsonb('roles').$type<RoleId[]>().notNull(),
    startsAt: time('starts_at').notNull(),
    durationMins: integer('duration_mins'),
    timeLabel: text('time_label').notNull(),
    prize: text('prize'),
    team: text('team'),
    tag: text('tag').notNull(),
    url: text('url').notNull(),
    createdAt: createdAt(),
    updatedAt: time('updated_at').notNull().defaultNow(),
  },
  (t) => [index('competitions_starts_idx').on(t.startsAt)],
)

export const bluebookEntries = pgTable(
  'bluebook_entries',
  {
    id: text('id').primaryKey(),
    edition: text('edition').notNull(),
    profile: text('profile').notNull(),
    name: text('name').notNull(),
    data: jsonb('data').$type<Company>().notNull(),
    searchText: text('search_text').notNull(),
    search: tsvector('search').generatedAlwaysAs(
      sql`setweight(to_tsvector('english', name), 'A') || setweight(to_tsvector('english', search_text), 'B')`,
    ),
  },
  (t) => [index('bluebook_entries_search_idx').using('gin', t.search)],
)

/** Counts what each student has used of the AI per day, to cap the bill. Each column has its own limit. */
export const aiUsage = pgTable(
  'ai_usage',
  {
    userId: userId(),
    day: date('day', { mode: 'string' }).notNull(),
    /** Questions to the assistant. */
    count: integer('count').notNull().default(0),
    /** Written cases checked. */
    checks: integer('checks').notNull().default(0),
    /** Checks that failed after the model may have worked on them. They use up nothing the student sees. */
    failedChecks: integer('failed_checks').notNull().default(0),
    /** Interviews in which Claude has replied. */
    interviews: integer('interviews').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
)

/** Where each interview with Claude stands. It holds counts and our own ids, and no word of what was said. */
export const interviews = pgTable(
  'interviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: userId(),
    roundId: text('round_id').notNull(),
    /** The ids of our questions, in the order they are asked. */
    questionIds: jsonb('question_ids').$type<string[]>().notNull(),
    /**
     * One entry for each line of the interviewer: the number of the question it belongs to, from 1. [1, 1, 2] is
     * question 1, a follow-up to it, and question 2, which waits for an answer.
     */
    path: jsonb('path').$type<number[]>().notNull().default([1]),
    /** Requests to Claude, failed ones included. Each one has its own number, so a late one can't change anything. */
    calls: integer('calls').notNull().default(0),
    /** How many of those were for the review. After the first, nothing more is asked. */
    reviews: integer('reviews').notNull().default(0),
    /** While Claude works on a request, no other one is let in. */
    busyUntil: time('busy_until'),
    /** Whether it has used up one of the day's interviews. */
    counted: boolean('counted').notNull().default(false),
    /** Whether the last question is done. */
    over: boolean('over').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('interviews_user_idx').on(t.userId, t.createdAt.desc())],
)

/** Counts one hour of people searches per student, so the limit holds across Lambda copies. */
export const peopleSearches = pgTable('people_searches', {
  userId: userId().primaryKey(),
  hour: time('hour').notNull(),
  count: integer('count').notNull(),
})
