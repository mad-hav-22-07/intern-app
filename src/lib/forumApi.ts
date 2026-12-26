import type {
  CommentInput,
  ForumComment,
  ForumPost,
  PostEdit,
  PostInput,
  PostQuery,
  ReportedPost,
  Target,
  Thread,
  TopicCounts,
  Vote,
} from '@shared/contracts/forum'
import { api } from '@/lib/api'

export const listPosts = (query: PostQuery, stop: AbortSignal, quiet: boolean) =>
  // A space as %20, because AWS doesn't say whether API Gateway reads a plus as one.
  api.get<ForumPost[]>(
    `/forum/posts?${String(new URLSearchParams({ ...query, limit: String(query.limit) })).replaceAll('+', '%20')}`,
    stop,
    quiet,
  )
export const topicCounts = (stop: AbortSignal, quiet: boolean) =>
  api.get<TopicCounts>('/forum/topics', stop, quiet)

export const getThread = (id: string, stop: AbortSignal, quiet: boolean) =>
  api.get<Thread>(`/forum/posts/${encodeURIComponent(id)}`, stop, quiet)
export const createPost = (input: PostInput, stop: AbortSignal) => api.post<ForumPost>('/forum/posts', input, stop)
export const editPost = (id: string, input: PostEdit) => api.patch<ForumPost>(`/forum/posts/${id}`, input)
export const deletePost = (id: string) => api.delete(`/forum/posts/${id}`)
export const acceptAnswer = (postId: string, commentId: string | null) =>
  api.put(`/forum/posts/${postId}/accepted`, { commentId })

export const createComment = (postId: string, input: CommentInput, stop: AbortSignal) =>
  api.post<ForumComment>(`/forum/posts/${postId}/comments`, input, stop)
export const editComment = (id: string, body: string) => api.patch<ForumComment>(`/forum/comments/${id}`, { body })
export const deleteComment = (id: string) => api.delete(`/forum/comments/${id}`)

export const vote = (target: Target, value: Vote) => api.put<{ score: number }>('/forum/votes', { target, value })
export const report = (target: Target, reason: string) => api.post('/forum/reports', { target, reason })

export const openReports = (stop: AbortSignal, quiet: boolean) =>
  api.get<ReportedPost[]>('/forum/reports', stop, quiet)
export const dismissReports = (postId: string) => api.post(`/forum/reports/${postId}/dismiss`)
