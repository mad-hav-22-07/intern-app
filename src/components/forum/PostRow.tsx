import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import type { ForumPost } from '@shared/contracts/forum'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Page'
import { Byline } from '@/components/forum/Byline'
import { VoteControl } from '@/components/forum/VoteControl'
import { TOPIC_LABEL } from '@/data/forum'
import { useAction } from '@/hooks/useForum'
import { timeAgo } from '@/lib/time'

export function PostRow({ post, onVote }: { post: ForumPost; onVote: (value: 1 | -1) => Promise<void> }) {
  const { error, run } = useAction()

  return (
    <li className="flex gap-4 px-5 py-4 transition-colors hover:bg-surface-2/60">
      <VoteControl score={post.score} myVote={post.myVote} onVote={(v) => run(() => onVote(v))} vertical />

      <div className="min-w-0 flex-1">
        <Link to={`/forum/${post.id}`} className="group block">
          <h2 className="text-[15px] font-medium leading-snug transition-colors [overflow-wrap:anywhere] group-hover:text-accent">
            {post.title}
          </h2>
          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted [overflow-wrap:anywhere]">
            {post.body}
          </p>
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {post.pinned && <Badge tone="accent">Pinned</Badge>}
          <span className="text-ink">{post.flair}</span>
          <span>· {TOPIC_LABEL[post.topic]}</span>
          <span>·</span>
          <Byline item={post} />
          <span>· {timeAgo(post.createdAt)}</span>
          {post.editedAt && <span>· edited</span>}
        </div>
        {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
      </div>

      <div className="flex w-20 shrink-0 flex-col items-end gap-1 text-xs text-muted">
        <span
          className="flex items-center gap-1 tabular-nums"
          title={`${post.commentCount} ${post.commentCount === 1 ? 'comment' : 'comments'}`}
        >
          <MessageCircle className="size-3.5" /> {post.commentCount}
        </span>
        {post.acceptedCommentId && <span className="font-medium text-accent">Answered</span>}
      </div>
    </li>
  )
}

export function PostRowSkeleton() {
  return (
    <li className="flex gap-4 px-5 py-4">
      <Skeleton className="h-14 w-6" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <Skeleton className="h-4 w-2/5" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-3 w-64" />
      </div>
    </li>
  )
}
