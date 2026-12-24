import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUp, Loader2, Plus, Search, X } from 'lucide-react'
import { POSTS_MAX, type PostInput, type PostQuery } from '@shared/contracts/forum'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Field'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { ComposeModal } from '@/components/forum/ComposeModal'
import { ErrorNote } from '@/components/forum/ErrorNote'
import { PostRow, PostRowSkeleton } from '@/components/forum/PostRow'
import { TOPICS } from '@/data/forum'
import * as forumApi from '@/lib/forumApi'
import { useForumList } from '@/hooks/useForum'
import { useApp } from '@/context/AppContext'
import { cn } from '@/lib/cn'

const PAGE_SIZE = 50
const SORTS: { value: PostQuery['sort']; label: string }[] = [
  { value: 'hot', label: 'Hot' },
  { value: 'new', label: 'New' },
  { value: 'top', label: 'Top' },
]
const RANGES: { value: PostQuery['range']; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Past week' },
  { value: 'all', label: 'All time' },
]
const RANGE_TEXT = { today: ' in the last 24 hours', week: ' in the past week', all: '' }

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return settled
}

export default function Forum() {
  const { logActivity } = useApp()
  const nav = useNavigate()

  // Filters live in the URL, so a filtered list can be shared as a link.
  const [params, setParams] = useSearchParams()
  const sort = SORTS.find((s) => s.value === params.get('sort'))?.value ?? 'hot'
  const range = RANGES.find((r) => r.value === params.get('range'))?.value ?? 'week'
  const topic = TOPICS.find((t) => t.id === params.get('topic'))
  const q = (params.get('q') ?? '').slice(0, 100)
  const [limit, setLimit] = useState(PAGE_SIZE)

  const setParam = useCallback(
    (key: string, value: string, fallback: string) => {
      setLimit(PAGE_SIZE)
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value === fallback) next.delete(key)
          else next.set(key, value)
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  // The box drives the URL and never the other way round, which would fight the typing.
  const [search, setSearch] = useState(q)
  const settled = useDebounced(search.trim(), 300)
  useEffect(() => setParam('q', settled, ''), [settled, setParam])

  const { data, error, busy, reload, refresh, vote } = useForumList({ topic: topic?.id ?? 'all', range, sort, q, limit })
  const [composing, setComposing] = useState(false)
  const listTop = useRef<HTMLDivElement>(null)

  const createPost = async (input: PostInput) => {
    const post = await forumApi.createPost(input)
    // Friends see the daily count, so an anonymous post that moved it would give its author away.
    if (!input.isAnonymous) logActivity('forum')
    nav(`/forum/${post.id}`)
  }

  const showNewPosts = async () => {
    await reload()
    listTop.current?.scrollIntoView({ block: 'start' })
  }

  const showAll = () => {
    setSearch('')
    setLimit(PAGE_SIZE)
    setParams({ range: 'all' }, { replace: true })
  }

  const counts = data?.counts
  const total = Object.values(counts ?? {}).reduce((a, b) => a + b, 0)
  const posts = data?.posts ?? []

  const topicButton = (id: string, label: string, count: number) => {
    const active = id === (topic?.id ?? 'all')
    return (
      <li key={id}>
        <button
          onClick={() => setParam('topic', id, 'all')}
          aria-current={active}
          className={cn(
            'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors',
            active ? 'bg-accent-soft font-medium text-accent' : 'text-muted hover:bg-surface-2 hover:text-ink',
          )}
        >
          {label}
          {count > 0 && <span className="text-xs tabular-nums">{count}</span>}
        </button>
      </li>
    )
  }

  return (
    <div>
      <PageHeader
        title="Forum"
        sub="Interview write-ups, questions and case partners, from IITM students."
        actions={
          <Button variant="primary" onClick={() => setComposing(true)}>
            <Plus className="size-4" /> New post
          </Button>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <aside className="self-start lg:sticky lg:top-24">
          <h2 className="mb-2 px-2.5 text-xs font-medium text-muted">Topics</h2>
          <ul className="space-y-0.5">
            {topicButton('all', 'All topics', total)}
            {TOPICS.map((t) => topicButton(t.id, t.label, counts?.[t.id] ?? 0))}
          </ul>
          <p className="mt-6 border-t border-line px-2.5 pt-4 text-xs leading-relaxed text-muted">
            Posts show your name and roll number unless you post anonymously. Admins remove spam, sales and made-up
            experiences.
          </p>
        </aside>

        <div className="min-w-0 scroll-mt-24 space-y-4" ref={listTop}>
          <div className="flex flex-wrap items-center gap-3">
            <Tabs label="Sort posts" value={sort} onChange={(v) => setParam('sort', v, 'hot')} items={SORTS} />
            <Tabs label="Time range" value={range} onChange={(v) => setParam('range', v, 'week')} items={RANGES} />
            <div className="relative min-w-64 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                value={search}
                maxLength={100}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search titles and posts"
                aria-label="Search posts"
                className="pl-9 pr-9"
              />
              {busy && data ? (
                <Loader2 className="absolute right-3 top-1/2 -mt-2 size-4 animate-spin text-muted" />
              ) : (
                search && (
                  <button
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                )
              )}
            </div>
          </div>

          {error && (
            <ErrorNote
              title={data ? 'This list has stopped updating' : 'Could not load the forum'}
              message={error.message}
              onRetry={data ? refresh : reload}
            />
          )}

          {!data && !error && (
            <Card>
              <ul className="divide-y divide-line" aria-label="Loading posts">
                {[1, 2, 3, 4, 5].map((n) => (
                  <PostRowSkeleton key={n} />
                ))}
              </ul>
            </Card>
          )}

          {posts.length > 0 && (
            <Card>
              {data && data.newPosts > 0 && (
                <div className="sticky top-24 z-10 flex h-0 justify-center">
                  <button
                    onClick={showNewPosts}
                    className="flex h-8 -translate-y-1/2 items-center gap-1.5 rounded-full border border-accent/40 bg-surface px-4 text-xs font-medium text-accent shadow-raised transition-colors hover:bg-accent hover:text-accent-fg"
                  >
                    <ArrowUp className="size-3.5" />
                    {data.newPosts} new {data.newPosts === 1 ? 'post' : 'posts'}
                  </button>
                </div>
              )}
              <ul className="divide-y divide-line">
                {posts.map((p) => (
                  <PostRow key={p.id} post={p} onVote={(v) => vote(p, v)} />
                ))}
              </ul>
            </Card>
          )}

          {data?.hasMore && limit < POSTS_MAX && (
            <div className="text-center">
              <Button disabled={busy} onClick={() => setLimit(limit + PAGE_SIZE)}>
                {busy ? 'Loading…' : 'Show more'}
              </Button>
            </div>
          )}
          {data?.hasMore && limit === POSTS_MAX && (
            <p className="text-center text-xs text-muted">
              Showing the first {POSTS_MAX}. Pick a topic or search to find older posts.
            </p>
          )}

          {data && posts.length === 0 && total === 0 && (
            <EmptyState
              title="No posts yet"
              sub="Ask a question, or write up an interview round while you still remember it."
              action={<Button onClick={() => setComposing(true)}>Write the first post</Button>}
            />
          )}
          {data && posts.length === 0 && total > 0 && (
            <EmptyState
              title={`No ${topic ? `${topic.label} ` : ''}posts${q && ` matching “${q}”`}${RANGE_TEXT[range]}`}
              sub={q ? 'Search looks through titles and posts, not names.' : undefined}
              action={<Button onClick={showAll}>Show all posts</Button>}
            />
          )}
        </div>
      </div>

      {composing && <ComposeModal onClose={() => setComposing(false)} onSubmit={createPost} />}
    </div>
  )
}
