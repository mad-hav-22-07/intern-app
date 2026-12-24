import type {
  CommentInput,
  ForumComment,
  ForumPost,
  ForumStats,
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

export const listPosts = (query: PostQuery) =>
  api.get<ForumPost[]>(`/forum/posts?${new URLSearchParams({ ...query, limit: String(query.limit) })}`)
export const topicCounts = () => api.get<TopicCounts>('/forum/topics')
export const myStats = () => api.get<ForumStats>('/forum/stats')

export const getThread = (id: string) => api.get<Thread>(`/forum/posts/${encodeURIComponent(id)}`)
export const createPost = (input: PostInput) => api.post<ForumPost>('/forum/posts', input)
export const editPost = (id: string, input: PostEdit) => api.patch<ForumPost>(`/forum/posts/${id}`, input)
export const deletePost = (id: string) => api.delete(`/forum/posts/${id}`)
export const acceptAnswer = (postId: string, commentId: string | null) =>
  api.put(`/forum/posts/${postId}/accepted`, { commentId })

export const createComment = (postId: string, input: CommentInput) =>
  api.post<ForumComment>(`/forum/posts/${postId}/comments`, input)
export const editComment = (id: string, body: string) => api.patch<ForumComment>(`/forum/comments/${id}`, { body })
export const deleteComment = (id: string) => api.delete(`/forum/comments/${id}`)

export const vote = (target: Target, value: Vote) => api.put<{ score: number }>('/forum/votes', { target, value })
export const report = (target: Target, reason: string) => api.post('/forum/reports', { target, reason })

export const openReports = () => api.get<ReportedPost[]>('/forum/reports')
export const dismissReports = (postId: string) => api.post(`/forum/reports/${postId}/dismiss`)
