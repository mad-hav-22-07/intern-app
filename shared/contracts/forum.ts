import { z } from 'zod'
import { isoTime, roleId, uuid } from './common'

export const TITLE_MIN = 5
export const TITLE_MAX = 200
export const BODY_MAX = 8000
export const COMMENT_MAX = 4000

export const topicId = z.union([roleId, z.literal('general')])
export type TopicId = z.infer<typeof topicId>

/**
 * `null` when the post is anonymous. The server drops the name; the browser must
 * never receive it, not even hidden.
 */
export const author = z.object({ name: z.string(), rollNo: z.string() }).nullable()

export const vote = z.union([z.literal(1), z.literal(-1), z.literal(0)])

export const forumPost = z.object({
  id: uuid,
  title: z.string(),
  body: z.string(),
  topic: topicId,
  flair: z.string(),
  author,
  isMine: z.boolean(),
  pinned: z.boolean(),
  score: z.number().int(),
  myVote: vote,
  reportedByMe: z.boolean(),
  commentCount: z.number().int(),
  acceptedCommentId: uuid.nullable(),
  createdAt: isoTime,
  editedAt: isoTime.nullable(),
})
export type ForumPost = z.infer<typeof forumPost>

export const forumComment = z.object({
  id: uuid,
  postId: uuid,
  parentId: uuid.nullable(),
  body: z.string(),
  author,
  isMine: z.boolean(),
  score: z.number().int(),
  myVote: vote,
  reportedByMe: z.boolean(),
  createdAt: isoTime,
  editedAt: isoTime.nullable(),
  /** Removed by its author, kept so the replies under it survive. */
  deleted: z.boolean(),
})
export type ForumComment = z.infer<typeof forumComment>

export const postQuery = z.object({
  topic: z.union([topicId, z.literal('all')]).default('all'),
  range: z.enum(['today', 'week', 'all']).default('all'),
  sort: z.enum(['hot', 'new', 'top']).default('hot'),
  q: z.string().trim().max(100).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})
export type PostQuery = z.infer<typeof postQuery>

export const postInput = z.object({
  title: z.string().trim().min(TITLE_MIN).max(TITLE_MAX),
  body: z.string().trim().min(1).max(BODY_MAX),
  topic: topicId,
  flair: z.string().trim().min(1).max(40),
  isAnonymous: z.boolean(),
})
export type PostInput = z.infer<typeof postInput>

export const postEdit = postInput.omit({ isAnonymous: true })
export type PostEdit = z.infer<typeof postEdit>

export const commentInput = z.object({
  parentId: uuid.nullable(),
  body: z.string().trim().min(1).max(COMMENT_MAX),
  isAnonymous: z.boolean(),
})
export type CommentInput = z.infer<typeof commentInput>

export const commentEdit = commentInput.pick({ body: true })

export const target = z.object({ kind: z.enum(['post', 'comment']), id: uuid })
export type Target = z.infer<typeof target>

export const voteInput = z.object({ target, value: vote })
export const reportInput = z.object({ target, reason: z.string().trim().max(200).default('other') })
export const acceptInput = z.object({ commentId: uuid.nullable() })

export const thread = z.object({ post: forumPost, comments: z.array(forumComment) })
export type Thread = z.infer<typeof thread>

export const forumStats = z.object({
  posts: z.number().int(),
  comments: z.number().int(),
  karma: z.number().int(),
})
export type ForumStats = z.infer<typeof forumStats>

/** Admins see the reports, but anonymous authors stay anonymous to them too. */
export const reportedPost = z.object({
  post: forumPost,
  reportCount: z.number().int(),
  reasons: z.array(z.string()),
})
export type ReportedPost = z.infer<typeof reportedPost>
