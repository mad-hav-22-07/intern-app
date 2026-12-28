import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUp } from 'lucide-react'
import { POSTS_MAX, type PostInput, type PostQuery } from '@shared/contracts/forum'
import { LoadError } from '@/components/friends/Status'
import { Button } from '@/components/ui/Button'
import { SearchField, Select } from '@/components/ui/Field'
import { EmptyState, FilterBar, PageHeader } from '@/components/ui/Page'
import { TopicNav } from '@/components/ui/TopicNav'
import { ComposeModal } from '@/components/forum/ComposeModal'
import { PostRow, PostRowSkeleton } from '@/components/forum/PostRow'
import { TOPICS } from '@/data/forum'
import * as forumApi from '@/lib/forumApi'
import { useFilterParams } from '@/hooks/useFilterParams'
import { useForumList } from '@/hooks/useForum'
import { useApp } from '@/context/AppContext'
import { cn } from '@/lib/cn'
import { keepFocus } from '@/lib/keepFocus'

const PAGE_SIZE = 50
const SORTS: { value: PostQuery['sort']; label: string }[] = [
  { value: 'hot', label: 'Popular now' },
  { value: 'new', label: 'Newest' },
  { value: 'top', label: 'Most votes' },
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
  const { logActivity, profile } = useApp()
  const nav = useNavigate()
  const { params, set, show } = useFilterParams()

  const sort = SORTS.find((s) => s.value === params.get('sort'))?.value ?? 'hot'
  const range = RANGES.find((r) => r.value === params.get('range'))?.value ?? 'week'
  const topic = TOPICS.find((t) => t.id === params.get('topic'))
  const search = (params.get('q') ?? '').slice(0, 100)
  const q = useDebounced(search.trim(), 300)

  // A longer list belongs to the filters it was asked for with.
  const filters = [topic?.id, range, sort, q].join('|')
  const [longer, setLonger] = useState({ filters, limit: PAGE_SIZE })
  const limit = longer.filters === filters ? longer.limit : PAGE_SIZE

  const { data, error, busy, reload, refresh, vote } = useForumList({ topic: topic?.id ?? 'all', range, sort, q, limit })
  const [composing, setComposing] = useState(false)

  const createPost = async (input: PostInput, stop: AbortSignal) => {
    const post = await forumApi.createPost(input, stop)
    // Friends would see this count go up just as an anonymous post appears.
    if (!input.isAnonymous) logActivity('forum')
    keepFocus()
    nav(`/forum/${post.id}`)
  }

  const showNewPosts = async () => {
    keepFocus()
    await reload()
    window.scrollTo(0, 0)
  }

  const counts = data?.counts
  const total = Object.values(counts ?? {}).reduce((a, b) => a + b, 0)
  const posts = data?.posts ?? []

  const topicLink = (id: string, title: string, count?: number) => {
    const to = new URLSearchParams(params)
    if (id) to.set('topic', id)
    else to.delete('topic')
    return { id, title, to: `?${to}`, done: 0, total: count }
  }
  const linksTo = (list: typeof TOPICS) => list.map((t) => topicLink(t.id, t.label, counts && (counts[t.id] ?? 0)))
  const isMine = ({ id }: (typeof TOPICS)[number]) => id !== 'general' && profile.targetRoles.includes(id)
  const groups = [
    { topics: [topicLink('', 'All topics', counts && total), ...linksTo(TOPICS.filter((t) => t.id === 'general'))] },
    { title: 'Your roles', topics: linksTo(TOPICS.filter(isMine)) },
    { title: 'Other roles', topics: linksTo(TOPICS.filter((t) => t.id !== 'general' && !isMine(t))) },
  ].filter((g) => g.topics.length)

  const shown = `${posts.length} ${posts.length === 1 ? 'post' : 'posts'}`

  return (
    <>
      <PageHeader
        title="Forum"
        sub="Interview write-ups, questions and case partners, from IIT Madras students."
        actions={<Button variant="primary" onClick={() => setComposing(true)}>New post</Button>}
      />
      <FilterBar count={busy ? 'Loading…' : data ? (data.hasMore ? `First ${shown}` : shown) : undefined}>
        <SearchField label="Search posts" className="w-64" value={search} onChange={(q) => set({ q })} />
        <div className="w-40">
          <Select aria-label="Sort posts" value={sort} onChange={(e) => set({ sort: e.target.value })}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
        </div>
        <div className="w-40">
          <Select aria-label="Time range" value={range} onChange={(e) => set({ range: e.target.value })}>
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </Select>
        </div>
      </FilterBar>

      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-10">
        <TopicNav groups={groups} current={topic?.id ?? ''} />
        <div>
          <h2 className="border-b border-line pb-3 text-xl font-semibold">{topic?.label ?? 'All topics'}</h2>

          {error && (
            <div className="mt-4">
              <LoadError
                message={`${data ? 'This list has stopped updating.' : 'The forum didn’t load.'} ${error.message}`}
                onRetry={data ? refresh : reload}
              />
            </div>
          )}

          {!data && !error && (
            <ul className="divide-y divide-line-soft" aria-label="Loading posts">
              {[1, 2, 3, 4, 5].map((n) => (
                <PostRowSkeleton key={n} />
              ))}
            </ul>
          )}

          {posts.length > 0 && (
            <>
              {data && data.newPosts > 0 && (
                <div className="sticky top-[calc(var(--bar)+1.5rem)] z-10 flex h-0 justify-center">
                  <Button size="sm" className="-mt-4 shadow-raised max-lg:-mt-5.5" onClick={showNewPosts}>
                    <ArrowUp className="size-3.5" />
                    {data.newPosts} new {data.newPosts === 1 ? 'post' : 'posts'}
                  </Button>
                </div>
              )}
              <ul className={cn('divide-y divide-line-soft', busy && 'opacity-50')}>
                {posts.map((p) => (
                  <PostRow key={p.id} post={p} showTopic={!topic} onVote={(v) => vote(p, v)} />
                ))}
              </ul>
            </>
          )}

          {data?.hasMore && limit < POSTS_MAX && (
            <Button className="mt-6" disabled={busy} onClick={() => setLonger({ filters, limit: limit + PAGE_SIZE })}>
              Show {PAGE_SIZE} more
            </Button>
          )}
          {data?.hasMore && limit === POSTS_MAX && (
            <p className="mt-6 text-xs text-muted">
              These are the first {POSTS_MAX}. Pick a topic or search to find older posts.
            </p>
          )}

          {data && posts.length === 0 && (
            <EmptyState
              className="mt-6"
              title={
                total === 0
                  ? 'No posts yet'
                  : `No ${topic ? `${topic.label} ` : ''}posts${q && ` matching “${q}”`}${RANGE_TEXT[range]}`
              }
              sub={
                total === 0
                  ? 'Ask a question, or write up an interview round while you still remember it.'
                  : q
                    ? 'Search looks through titles and posts, not names.'
                    : undefined
              }
              action={
                total === 0 ? (
                  <Button onClick={() => setComposing(true)}>Write the first post</Button>
                ) : (
                  <Button
                    onClick={() => {
                      keepFocus()
                      show(new URLSearchParams({ range: 'all' }))
                    }}
                  >
                    Show all posts
                  </Button>
                )
              }
            />
          )}
        </div>
      </div>

      {composing && <ComposeModal onClose={() => setComposing(false)} onSubmit={createPost} />}
    </>
  )
}
