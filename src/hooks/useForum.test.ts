import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ForumComment, ForumPost, PostQuery } from '@shared/contracts/forum'
import { nestComments } from '@/components/forum/replies'
import { mergePosts, useForumList } from './useForum'

const post = (id: string, change: Partial<ForumPost> = {}) =>
  ({ id, title: id, score: 0, myVote: 0, ...change }) as ForumPost
const comment = (id: string, change: Partial<ForumComment> = {}) =>
  ({ id, parentId: null, score: 0, createdAt: '2026-12-01T00:00:00Z', ...change }) as ForumComment
const query: PostQuery = { topic: 'all', range: 'all', sort: 'hot', q: '', limit: 50 }

/** Answers each request only when the test says so. */
let requests: { url: string; answer: (body: unknown, status?: number) => void }[]
beforeEach(() => {
  requests = []
  vi.stubGlobal('fetch', (url: string) => {
    if (url === '/api/forum/topics') return Promise.resolve(new Response('{}'))
    return new Promise<Response>((resolve) =>
      requests.push({ url, answer: (body, status = 200) => resolve(new Response(JSON.stringify(body), { status })) }),
    )
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function openList(posts: ForumPost[]) {
  const hook = renderHook((props: PostQuery) => useForumList(props), { initialProps: query })
  await waitFor(() => expect(requests).toHaveLength(1))
  requests[0].answer(posts)
  await waitFor(() => expect(hook.result.current.data?.posts).toEqual(posts))
  return hook
}

test('a refresh that started before my vote does not undo it', async () => {
  const { result } = await openList([post('a')])
  act(() => void window.dispatchEvent(new Event('focus')))
  await waitFor(() => expect(requests).toHaveLength(2))

  act(() => void result.current.vote(post('a'), 1))
  expect(result.current.data?.posts[0]).toMatchObject({ score: 1, myVote: 1 })
  await waitFor(() => expect(requests).toHaveLength(3))
  await act(async () => requests[2].answer({ score: 1 }))

  await act(async () => requests[1].answer([post('a')]))
  expect(result.current.data?.posts[0]).toMatchObject({ score: 1, myVote: 1 })

  await waitFor(() => expect(requests).toHaveLength(4))
  await act(async () => requests[3].answer([post('a', { score: 4, myVote: 1 })]))
  await waitFor(() => expect(result.current.data?.posts[0]).toMatchObject({ score: 4, myVote: 1 }))
})

test('a vote the server refuses is taken back', async () => {
  const { result } = await openList([post('a', { score: 3 })])
  let failure: unknown
  act(() => void result.current.vote(post('a', { score: 3 }), -1).catch((e) => (failure = e)))
  expect(result.current.data?.posts[0].score).toBe(2)
  await waitFor(() => expect(requests).toHaveLength(2))
  await act(async () => requests[1].answer({ error: { code: 'not_found', message: 'Post not found.' } }, 404))
  expect(failure).toMatchObject({ message: 'Post not found.' })
  expect(result.current.data?.posts[0]).toMatchObject({ score: 3, myVote: 0 })
})

test('a slow answer to an old filter never replaces the current one', async () => {
  const { result, rerender } = await openList([post('a')])
  rerender({ ...query, topic: 'sde' })
  rerender({ ...query, topic: 'quant' })
  await waitFor(() => expect(requests).toHaveLength(3))
  await act(async () => requests[2].answer([post('quant')]))
  await act(async () => requests[1].answer([post('sde')]))
  expect(result.current.data?.posts.map((p) => p.id)).toEqual(['quant'])
})

test('a background refresh keeps the order, drops deleted posts and only counts new ones', () => {
  const shown = { posts: [post('a'), post('b'), post('c')], counts: {}, newPosts: 0, hasMore: false }
  const fresh = {
    posts: [post('new'), post('c', { score: 9 }), post('a')],
    counts: { sde: 3 },
    newPosts: 0,
    hasMore: true,
  }
  expect(mergePosts(shown, fresh)).toEqual({
    posts: [post('a'), post('c', { score: 9 })],
    counts: { sde: 3 },
    newPosts: 1,
    hasMore: true,
  })
  expect(mergePosts({ ...shown, posts: [] }, fresh)).toBe(fresh)
})

test('comments nest, the accepted answer leads, and new votes do not reorder them', () => {
  const comments = [
    comment('low', { score: 50 }),
    comment('high', { score: 5 }),
    comment('answer'),
    comment('reply', { parentId: 'low' }),
    comment('orphan', { parentId: 'gone', score: -1 }),
  ]
  const ranks = new Map([['low', 1]])
  const tree = nestComments(comments, 'best', 'answer', ranks)
  expect(tree.map((c) => c.id)).toEqual(['answer', 'high', 'low', 'orphan'])
  expect(tree[2].replies.map((c) => c.id)).toEqual(['reply'])
})

const MINUTE = 60_000
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const input = (event: string) => act(async () => void window.dispatchEvent(new Event(event)))

/** `openList` waits on real time, so a test with a frozen clock opens the list this way. */
async function openListOnFakeClock() {
  vi.useFakeTimers()
  const hook = renderHook(() => useForumList(query))
  await pass(0)
  requests[0].answer([post('a')])
  await pass(0)
  expect(hook.result.current.data?.posts).toEqual([post('a')])
  requests.length = 0
}

test('refreshes every 30 seconds, but not in a hidden tab', async () => {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  await openListOnFakeClock()
  await pass(MINUTE)
  expect(requests).toHaveLength(2)
  visibility.mockReturnValue('hidden')
  await pass(MINUTE)
  expect(requests).toHaveLength(2)
})

test.each(['pointermove', 'keydown', 'wheel'])('goes quiet after 5 idle minutes and refreshes once on %s', async (event) => {
  await openListOnFakeClock()
  await pass(5 * MINUTE)
  const beforePause = requests.length
  expect(beforePause).toBeGreaterThan(0)
  await pass(60 * MINUTE)
  expect(requests).toHaveLength(beforePause)

  await input(event)
  await input(event)
  expect(requests).toHaveLength(beforePause + 1)
  await pass(MINUTE)
  expect(requests).toHaveLength(beforePause + 3)
})

test('input keeps the timer going, and focus after a break refreshes only once', async () => {
  await openListOnFakeClock()
  for (let i = 0; i < 5; i++) {
    await pass(4 * MINUTE)
    await input('keydown')
  }
  expect(requests).toHaveLength(40)

  await pass(30 * MINUTE)
  const paused = requests.length
  await input('focus')
  await input('pointermove')
  expect(requests).toHaveLength(paused + 1)
})
