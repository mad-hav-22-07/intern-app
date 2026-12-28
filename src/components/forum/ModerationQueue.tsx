import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ForumComment, ForumPost, ReportedPost } from '@shared/contracts/forum'
import { Row } from '@/components/friends/Row'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/Page'
import { byline } from '@/components/forum/byline'
import { RichText } from '@/components/forum/RichText'
import { useAction, useLive } from '@/hooks/useForum'
import { isWide } from '@/hooks/useWide'
import * as forumApi from '@/lib/forumApi'
import { timeAgo } from '@/lib/time'

/** "3 reports: Spam or selling something (2), Something else" */
function summary(reasons: string[]): string {
  const counts = new Map<string, number>()
  for (const r of reasons) counts.set(r, (counts.get(r) ?? 0) + 1)
  const list = [...counts].map(([reason, n]) => (n > 1 ? `${reason} (${n})` : reason)).join(', ')
  return `${reasons.length} ${reasons.length === 1 ? 'report' : 'reports'}: ${list}`
}

function DeleteButton({ label, onDelete }: { label: string; onDelete: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false)
  return (
    <Button
      size="sm"
      variant={confirming ? 'danger' : 'secondary'}
      onBlur={() => setConfirming(false)}
      onClick={(e) => {
        // The second tap of a double tap mustn't delete.
        if (e.detail > 1 && !isWide()) return
        if (confirming) void onDelete()
        else setConfirming(true)
      }}
    >
      {confirming ? 'Delete for good?' : label}
    </Button>
  )
}

function Reported({ item, reasons, children }: { item: ForumPost | ForumComment; reasons: string[]; children?: React.ReactNode }) {
  return (
    <>
      <p className="wrap-anywhere text-xs text-muted">
        {byline(item)} · {timeAgo(item.createdAt)}
      </p>
      <RichText className="mt-1.5 line-clamp-5 max-w-[80ch] text-sm leading-relaxed">{item.body}</RichText>
      {reasons.length > 0 && <p className="mt-2 text-xs text-danger">{summary(reasons)}</p>}
      {children}
    </>
  )
}

function QueueRow({
  entry: { post, reasons, comments },
  onDismiss,
  onDeletePost,
  onDeleteComment,
}: {
  entry: ReportedPost
  onDismiss: () => Promise<unknown>
  onDeletePost: () => Promise<unknown>
  onDeleteComment: (id: string) => Promise<unknown>
}) {
  const { error, run } = useAction()
  return (
    <Row className="py-5">
      <div className="stack-row flex items-start gap-6">
        <div className="stack-main min-w-0 flex-1">
          <Link
            to={`/forum/${post.id}`}
            className="tap block wrap-anywhere text-base font-medium hover:underline"
          >
            {post.title}
          </Link>
          <Reported item={post} reasons={reasons} />
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" onClick={() => void run(onDismiss)}>
            Dismiss reports
          </Button>
          <DeleteButton label="Delete post" onDelete={() => run(onDeletePost)} />
        </div>
      </div>

      {comments.length > 0 && (
        <ul className="mt-4 space-y-4 border-l border-line pl-5">
          {comments.map(({ comment, reasons }) => (
            <Row key={comment.id} className="stack-row flex items-start gap-6">
              <div className="stack-main min-w-0 flex-1">
                <Reported item={comment} reasons={reasons} />
              </div>
              <DeleteButton label="Delete comment" onDelete={() => run(() => onDeleteComment(comment.id))} />
            </Row>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}
    </Row>
  )
}

export function ModerationQueue() {
  const { data: queue, error, reload, refresh, write } = useLive(forumApi.openReports)

  const drop = useCallback((id: string) => (shown: ReportedPost[]) => shown.filter((r) => r.post.id !== id), [])
  const dropComment = (id: string) => (shown: ReportedPost[]) =>
    shown
      .map((r) => ({ ...r, comments: r.comments.filter((c) => c.comment.id !== id) }))
      .filter((r) => r.reportCount || r.comments.length)

  const failed = error && (
    <LoadError message={`The reports didn’t load. ${error.message}`} onRetry={queue ? refresh : reload} />
  )
  if (!queue) return failed || <RowSkeletons />

  return (
    <div className="space-y-4">
      {failed}
      {queue.length ? (
        <ul className="divide-y divide-line-soft border-t border-line">
          {queue.map((entry) => (
            <QueueRow
              key={entry.post.id}
              entry={entry}
              onDismiss={() => write(() => forumApi.dismissReports(entry.post.id), drop(entry.post.id))}
              onDeletePost={() => write(() => forumApi.deletePost(entry.post.id), drop(entry.post.id))}
              onDeleteComment={(id) => write(() => forumApi.deleteComment(id), dropComment(id))}
            />
          ))}
        </ul>
      ) : (
        <EmptyState title="No open reports" sub="Posts and comments show up here when a student reports them." />
      )}
    </div>
  )
}
