import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CommentInput, ForumPost, PostEdit, PostQuery, Target, Thread, TopicCounts, Vote } from '@shared/contracts/forum'
import { nestComments, type CommentSort } from '@/components/forum/replies'
import { ApiError } from '@/lib/api'
import * as forumApi from '@/lib/forumApi'

const REFRESH_MS = 30_000
/** An open tab nobody is using must go quiet, or the live database never sleeps and keeps costing money. */
const IDLE_MS = 5 * 60_000
// `wheel` rather than `scroll`: the browser also fires `scroll` when a refresh adds rows above the reader.
const INPUT_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel']

/**
 * Loads data, then refreshes it on window focus, every 30 seconds while the student is active in a
 * visible tab, and as soon as they come back from a break. `get` must keep its identity between renders; a new one means a new load.
 * It gets a signal that ends when its answer is no longer wanted, and whether nobody is waiting for it. `merge` limits
 * what a background refresh may change on screen.
 */
export function useLive<T>(get: (stop: AbortSignal, quiet: boolean) => Promise<T>, merge?: (shown: T, fresh: T) => T) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(true)
  const latest = useRef(new AbortController())
  const loading = useRef(false)
  const writes = useRef(0)

  const load = useCallback(
    async (background: boolean, quiet = false) => {
      if (background && loading.current) return
      latest.current.abort()
      const { signal } = (latest.current = new AbortController())
      if (!background) {
        loading.current = true
        setBusy(true)
      }
      try {
        let fresh: T
        let before: number
        // A response from before your own write would undo it on screen, so ask again.
        do {
          before = writes.current
          fresh = await get(signal, quiet)
          if (signal.aborted) return
        } while (before !== writes.current)
        setData((shown) => (background && shown && merge ? merge(shown, fresh) : fresh))
        setError(null)
      } catch (e) {
        if (signal.aborted) return
        if (!(e instanceof ApiError)) throw e
        setError(e)
        if (!background || e.status === 404) setData(null)
      } finally {
        if (!signal.aborted && !background) {
          loading.current = false
          setBusy(false)
        }
      }
    },
    [get, merge],
  )

  useEffect(() => {
    void load(false)
    let lastInput = Date.now()
    const isIdle = () => Date.now() - lastInput >= IDLE_MS
    const refresh = () => {
      if (document.visibilityState === 'visible') void load(true, true)
    }
    const onTimer = () => {
      if (!isIdle()) refresh()
    }
    const onInput = () => {
      const wasIdle = isIdle()
      lastInput = Date.now()
      if (wasIdle) refresh()
    }
    const onFocus = () => {
      lastInput = Date.now()
      refresh()
    }

    const timer = setInterval(onTimer, REFRESH_MS)
    window.addEventListener('focus', onFocus)
    for (const event of INPUT_EVENTS) window.addEventListener(event, onInput, { capture: true, passive: true })
    return () => {
      latest.current.abort()
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      for (const event of INPUT_EVENTS) window.removeEventListener(event, onInput, { capture: true })
    }
  }, [load])

  const patch = useCallback((change: (shown: T) => T) => setData((shown) => shown && change(shown)), [])

  const write = useCallback(async <R,>(send: () => Promise<R>, apply: (shown: T, result: R) => T): Promise<R> => {
    writes.current++
    try {
      const result = await send()
      patch((shown) => apply(shown, result))
      return result
    } finally {
      writes.current++
    }
  }, [patch])

  return {
    data,
    error,
    busy,
    reload: useCallback(() => load(false), [load]),
    refresh: useCallback(() => load(true), [load]),
    patch,
    write,
  }
}

/** Runs a write and keeps its error, so it can be shown beside the button that caused it. */
export function useAction() {
  const [error, setError] = useState<string | null>(null)
  const run = useCallback(async (work: () => Promise<unknown>) => {
    setError(null)
    try {
      await work()
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      setError(e.message)
    }
  }, [])
  return { error, run }
}

type Votable = { id: string; score: number; myVote: Vote }

/** Shows the vote at once, then the server's score, or puts the old one back if it failed. */
async function castVote<T>(
  live: Pick<ReturnType<typeof useLive<T>>, 'patch' | 'write'>,
  kind: Target['kind'],
  item: Votable,
  value: 1 | -1,
  apply: (shown: T, change: Votable) => T,
) {
  const { id, score, myVote } = item
  const next = myVote === value ? 0 : value
  live.patch((shown) => apply(shown, { id, myVote: next, score: score + next - myVote }))
  try {
    await live.write(
      () => forumApi.vote({ kind, id }, next),
      (shown, result) => apply(shown, { id, myVote: next, score: result.score }),
    )
  } catch (e) {
    live.patch((shown) => apply(shown, { id, myVote, score }))
    throw e
  }
}

type PostList = { posts: ForumPost[]; counts: TopicCounts; newPosts: number; hasMore: boolean }

/** Updates the rows on screen without moving them. New posts are only counted, for the reader to pull in. */
export function mergePosts(shown: PostList, fresh: PostList): PostList {
  if (!shown.posts.length) return fresh
  const byId = new Map(fresh.posts.map((p) => [p.id, p]))
  const onScreen = new Set(shown.posts.map((p) => p.id))
  return {
    ...fresh,
    posts: shown.posts.flatMap((p) => byId.get(p.id) ?? []),
    newPosts: fresh.posts.filter((p) => !onScreen.has(p.id)).length,
  }
}

const applyToList = (list: PostList, change: Votable): PostList => ({
  ...list,
  posts: list.posts.map((p) => (p.id === change.id ? { ...p, ...change } : p)),
})

export function useForumList({ topic, range, sort, q, limit }: PostQuery) {
  const get = useCallback(async (stop: AbortSignal, quiet: boolean): Promise<PostList> => {
    const [posts, counts] = await Promise.all([
      forumApi.listPosts({ topic, range, sort, q, limit }, stop, quiet),
      forumApi.topicCounts(stop, quiet),
    ])
    return { posts, counts, newPosts: 0, hasMore: posts.length === limit }
  }, [topic, range, sort, q, limit])
  const live = useLive(get, mergePosts)

  return {
    ...live,
    vote: (post: ForumPost, value: 1 | -1) => castVote(live, 'post', post, value, applyToList),
  }
}

const applyToThread = (thread: Thread, change: { id: string } & Partial<Votable & { reportedByMe: boolean }>): Thread => ({
  post: thread.post.id === change.id ? { ...thread.post, ...change } : thread.post,
  comments: thread.comments.map((c) => (c.id === change.id ? { ...c, ...change } : c)),
})

export function useForumThread(postId: string) {
  const live = useLive(useCallback((stop: AbortSignal, quiet: boolean) => forumApi.getThread(postId, stop, quiet), [postId]))
  const { data, write } = live

  const [sort, setSort] = useState<CommentSort>('best')
  const ranks = useRef(new Map<string, number>())
  const comments = useMemo(() => {
    if (!data) return []
    for (const c of data.comments) if (!ranks.current.has(c.id)) ranks.current.set(c.id, c.score)
    return nestComments(data.comments, sort, data.post.acceptedCommentId, ranks.current)
  }, [data, sort])

  return {
    ...live,
    comments,
    sort,
    setSort: (next: CommentSort) => {
      ranks.current.clear()
      setSort(next)
    },
    vote: (kind: Target['kind'], item: Votable, value: 1 | -1) => castVote(live, kind, item, value, applyToThread),
    editPost: (input: PostEdit) =>
      write(
        () => forumApi.editPost(postId, input),
        (thread, post) => ({ ...thread, post }),
      ),
    addComment: (input: CommentInput, stop: AbortSignal) =>
      write(
        () => forumApi.createComment(postId, input, stop),
        ({ post, comments }, added) => {
          // Your own comment starts at the top, or it could land far below the box you wrote it in.
          ranks.current.set(added.id, Infinity)
          return { post: { ...post, commentCount: post.commentCount + 1 }, comments: [...comments, added] }
        },
      ),
    editComment: (id: string, body: string) =>
      write(
        () => forumApi.editComment(id, body),
        (thread, edited) => ({ ...thread, comments: thread.comments.map((c) => (c.id === id ? edited : c)) }),
      ),
    deleteComment: async (id: string) => {
      await write(
        () => forumApi.deleteComment(id),
        (thread) => thread,
      )
      await live.refresh()
    },
    accept: (commentId: string | null) =>
      write(
        () => forumApi.acceptAnswer(postId, commentId),
        (thread) => ({ ...thread, post: { ...thread.post, acceptedCommentId: commentId } }),
      ),
    report: (target: Target, reason: string) =>
      write(
        () => forumApi.report(target, reason),
        (thread) => applyToThread(thread, { id: target.id, reportedByMe: true }),
      ),
  }
}
