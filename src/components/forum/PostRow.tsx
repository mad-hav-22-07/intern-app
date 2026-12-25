import { Link } from 'react-router-dom'
import { Check, MessageCircle } from 'lucide-react'
import type { ForumPost } from '@shared/contracts/forum'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Page'
import { byline } from '@/components/forum/byline'
import { VoteControl } from '@/components/forum/VoteControl'
import { flairLabel, TOPIC_LABEL } from '@/data/forum'
import { useAction } from '@/hooks/useForum'
import { timeAgo } from '@/lib/time'

export function PostRow({
  post,
  showTopic,
  onVote,
}: {
  post: ForumPost
  /** Off in the list of one topic. */
  showTopic: boolean
  onVote: (value: 1 | -1) => Promise<void>
}) {
  const { error, run } = useAction()
  const details = [
    flairLabel(post.flair),
    showTopic && TOPIC_LABEL[post.topic],
    byline(post),
    timeAgo(post.createdAt) + (post.editedAt ? ', edited' : ''),
  ]

  return (
    <li className="stack-row flex items-start gap-8 py-4">
      <div className="stack-main min-w-0 flex-1">
        <Link to={`/forum/${post.id}`} className="group block">
          <h3 className="wrap-anywhere text-base font-medium group-hover:underline">
            {post.pinned && <Badge tone="accent" className="mr-2 align-[2px]">Pinned</Badge>}
            {post.title}
          </h3>
          <p className="mt-0.5 line-clamp-2 max-w-[80ch] wrap-anywhere text-sm text-muted">{post.body}</p>
        </Link>
        <p className="mt-1.5 wrap-anywhere text-xs text-muted">
          {post.acceptedCommentId && (
            <span className="mr-3 inline-flex items-center gap-1 align-bottom font-medium text-correct">
              <Check className="size-3.5" /> Answered
            </span>
          )}
          {details.filter(Boolean).join(' · ')}
        </p>
        {error && <p role="alert" className="mt-1.5 text-xs text-danger">{error}</p>}
      </div>

      <div className="flex shrink-0 items-center gap-5">
        <span
          className="flex w-10 items-center justify-end gap-1.5 text-xs tabular-nums text-muted max-sm:w-auto"
          title={`${post.commentCount} ${post.commentCount === 1 ? 'comment' : 'comments'}`}
        >
          <MessageCircle className="size-3.5" /> {post.commentCount}
        </span>
        <VoteControl score={post.score} myVote={post.myVote} onVote={(v) => run(() => onVote(v))} />
      </div>
    </li>
  )
}

export function PostRowSkeleton() {
  return (
    <li className="space-y-2.5 py-4">
      <Skeleton className="h-5 w-2/5" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-3.5 w-64" />
    </li>
  )
}
