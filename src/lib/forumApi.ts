import { API_BASE, getAuthToken } from '@/lib/auth'
import type {
  EditPostInput,
  ForumComment,
  ForumPost,
  ListOptions,
  NewCommentInput,
  NewPostInput,
  VoteMap,
  VoteTarget,
} from '@/lib/forumTypes'

/**
 * Forum client backed by the FastAPI + Neon PostgreSQL API (`/api/forum/*`).
 *
 * Every post and comment is checked by the backend's automated moderation filter
 * before being saved. Mutations notify local listeners immediately; a periodic
 * background check surfaces new posts from other students.
 */

export type Author = { name: string; roll: string }
export type MyStats = { posts: number; comments: number; karma: number }

export const isShared = true

type Listener = (info: { self: boolean }) => void
const listeners = new Set<Listener>()
const reportedCache = new Set<string>()

function emit(self: boolean): void {
  for (const fn of listeners) fn({ self })
}

function authHeaders(json = false): HeadersInit {
  const token = getAuthToken()
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

async function readError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown; error?: unknown }
    if (typeof data.detail === 'string') return data.detail
    if (typeof data.error === 'string') return data.error
  } catch {
    // Non-JSON response.
  }
  return `Forum request failed (${res.status}).`
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init)
  if (!res.ok) {
    throw new Error(await readError(res))
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export async function listPosts(opts: ListOptions): Promise<ForumPost[]> {
  const qs = new URLSearchParams({
    topic: opts.topic,
    range: opts.range,
    sort: opts.sort,
    query: opts.query,
  })
  const data = await request<{ items: ForumPost[] }>(`/api/forum/posts?${qs.toString()}`, {
    headers: authHeaders(),
  })
  return data.items
}

export async function topicCounts(): Promise<Record<string, number>> {
  const data = await request<{ counts: Record<string, number> }>('/api/forum/topics', {
    headers: authHeaders(),
  })
  return data.counts
}

export async function getPost(
  id: string,
): Promise<{ post: ForumPost; comments: ForumComment[] } | null> {
  const res = await fetch(`${API_BASE}/api/forum/posts/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(await readError(res))
  return (await res.json()) as { post: ForumPost; comments: ForumComment[] }
}

export async function createPost(input: NewPostInput, _author: Author): Promise<ForumPost> {
  const post = await request<ForumPost>('/api/forum/posts', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(input),
  })
  emit(true)
  return post
}

export async function updatePost(id: string, input: EditPostInput): Promise<void> {
  await request<ForumPost>(`/api/forum/posts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(true),
    body: JSON.stringify(input),
  })
  emit(true)
}

export async function deletePost(id: string): Promise<void> {
  await request<void>(`/api/forum/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  emit(true)
}

export async function createComment(
  input: NewCommentInput,
  _author: Author,
): Promise<ForumComment> {
  const comment = await request<ForumComment>('/api/forum/comments', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(input),
  })
  emit(true)
  return comment
}

export async function updateComment(id: string, body: string): Promise<void> {
  await request<ForumComment>(`/api/forum/comments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(true),
    body: JSON.stringify({ body }),
  })
  emit(true)
}

export async function deleteComment(id: string): Promise<void> {
  await request<void>(`/api/forum/comments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  emit(true)
}

export async function myVotes(): Promise<VoteMap> {
  if (!getAuthToken()) return {}
  const data = await request<{ votes: VoteMap }>('/api/forum/votes', {
    headers: authHeaders(),
  })
  return data.votes
}

export async function vote(target: VoteTarget, value: 1 | -1): Promise<void> {
  await request<{ score: number; value: number }>('/api/forum/votes', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ kind: target.kind, id: target.id, value }),
  })
}

export async function acceptAnswer(postId: string, commentId: string | null): Promise<void> {
  await request<{ acceptedCommentId: string | null }>(
    `/api/forum/posts/${encodeURIComponent(postId)}/accept`,
    {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ commentId }),
    },
  )
  emit(true)
}

export async function report(target: VoteTarget, reason = 'other'): Promise<void> {
  reportedCache.add(target.id)
  await request<{ reported: boolean }>('/api/forum/reports', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ kind: target.kind, id: target.id, reason }),
  })
  emit(true)
}

export function myReports(): string[] {
  return [...reportedCache]
}

export async function myStats(): Promise<MyStats> {
  if (!getAuthToken()) return { posts: 0, comments: 0, karma: 0 }
  return request<MyStats>('/api/forum/stats', {
    headers: authHeaders(),
  })
}

export function subscribe(onChange: (info: { self: boolean }) => void): () => void {
  listeners.add(onChange)
  const timer = window.setInterval(() => onChange({ self: false }), 25_000)
  return () => {
    listeners.delete(onChange)
    window.clearInterval(timer)
  }
}
