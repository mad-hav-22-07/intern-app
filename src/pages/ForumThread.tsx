import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Link2 } from 'lucide-react'
import type { CommentInput, Target } from '@shared/contracts/forum'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState, Skeleton } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { ActionsMenu } from '@/components/forum/ActionsMenu'
import { Byline } from '@/components/forum/Byline'
import { CommentBox, CommentTree } from '@/components/forum/CommentTree'
import { ComposeModal } from '@/components/forum/ComposeModal'
import { ErrorNote } from '@/components/forum/ErrorNote'
import { ReportModal } from '@/components/forum/ReportModal'
import { RichText } from '@/components/forum/RichText'
import { VoteControl } from '@/components/forum/VoteControl'
import { TOPIC_LABEL } from '@/data/forum'
import * as forumApi from '@/lib/forumApi'
import { timeAgo } from '@/lib/time'
import { useAction, useForumThread } from '@/hooks/useForum'
import { useApp } from '@/context/AppContext'

export default function ForumThread() {
  const { postId = '' } = useParams<{ postId: string }>()
  return <Thread key={postId} postId={postId} />
}

function CopyLink() {
  const [label, setLabel] = useState('Copy link')
  const copy = () =>
    navigator.clipboard.writeText(window.location.href).then(
      () => setLabel('Link copied'),
      () => setLabel('Copying is blocked, use the address bar'),
    )
  return (
    <Button size="sm" variant="ghost" onClick={copy} onBlur={() => setLabel('Copy link')}>
      <Link2 className="size-3.5" /> {label}
    </Button>
  )
}

function Thread({ postId }: { postId: string }) {
  const { isAdmin, logActivity } = useApp()
  const nav = useNavigate()
  const thread = useForumThread(postId)
  const { data, error, comments } = thread
  const [editing, setEditing] = useState(false)
  const [reporting, setReporting] = useState<Target | null>(null)
  const { error: postError, run } = useAction()

  const back = (
    <Link to="/forum" className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-accent">
      <ArrowLeft className="size-4" /> Back to forum
    </Link>
  )

  if (!data && !error) {
    return (
      <div className="space-y-5" aria-label="Loading post">
        {back}
        <Card className="space-y-3 p-6">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-6 w-3/5" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
        </Card>
      </div>
    )
  }
  if (!data && error) {
    const gone = error.status === 404 || error.status === 400
    return (
      <div className="space-y-5">
        {back}
        {gone ? (
          <EmptyState
            title="This post isn't here"
            sub="Its author or an admin may have deleted it, or the link is incomplete."
            action={<Button onClick={() => nav('/forum')}>See all posts</Button>}
          />
        ) : (
          <ErrorNote title="Could not load this post" message={error.message} onRetry={thread.reload} />
        )}
      </div>
    )
  }
  if (!data) return null

  const { post } = data
  // Someone already anonymous here shouldn't reveal themselves by forgetting the toggle.
  const startAnonymous = [post, ...data.comments].some((x) => x.isMine && !x.author)

  const addComment = async (input: CommentInput) => {
    await thread.addComment(input)
    // As for posts: friends would see this count go up just as an anonymous comment appears.
    if (!input.isAnonymous) logActivity('forum')
  }
  const deletePost = async () => {
    await forumApi.deletePost(postId)
    nav('/forum', { replace: true })
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        {back}
        <CopyLink />
      </div>

      {error && (
        <ErrorNote title="This page has stopped updating" message={error.message} onRetry={thread.refresh} />
      )}

      <Card className="flex gap-5 p-6">
        <VoteControl
          score={post.score}
          myVote={post.myVote}
          onVote={(v) => run(() => thread.vote('post', post, v))}
          vertical
        />
        <article className="min-w-0 flex-1">
          <div className="flex min-h-7 items-center gap-2 text-xs text-muted">
            {post.pinned && <Badge tone="accent">Pinned</Badge>}
            <span>
              <span className="text-ink">{post.flair}</span> · {TOPIC_LABEL[post.topic]}
            </span>
            <span className="flex-1" />
            {(post.isMine || isAdmin) && (
              <ActionsMenu
                subject="post"
                onEdit={post.isMine ? () => setEditing(true) : undefined}
                onDelete={() => void run(deletePost)}
              />
            )}
          </div>
          <h1 className="mt-1 max-w-3xl text-xl font-semibold leading-snug tracking-tight [overflow-wrap:anywhere]">
            {post.title}
          </h1>
          <p className="mt-1.5 text-xs text-muted">
            <Byline item={post} /> · {timeAgo(post.createdAt)}
            {post.editedAt && ` · edited ${timeAgo(post.editedAt)}`}
          </p>
          <RichText className="mt-4 max-w-3xl text-sm leading-relaxed">{post.body}</RichText>
          {!post.isMine && (
            <button
              onClick={() => setReporting({ kind: 'post', id: post.id })}
              disabled={post.reportedByMe}
              className="mt-4 text-xs text-muted transition-colors hover:text-ink disabled:pointer-events-none"
            >
              {post.reportedByMe ? 'You reported this post' : 'Report post'}
            </button>
          )}
          {postError && (
            <p role="alert" className="mt-2 text-xs text-danger">
              {postError}
            </p>
          )}
        </article>
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">
            {post.commentCount} {post.commentCount === 1 ? 'comment' : 'comments'}
          </h2>
          {post.commentCount > 1 && (
            <Tabs
              label="Sort comments"
              size="sm"
              value={thread.sort}
              onChange={thread.setSort}
              items={[
                { value: 'best', label: 'Best' },
                { value: 'new', label: 'Newest' },
                { value: 'old', label: 'Oldest' },
              ]}
            />
          )}
        </div>
        <CommentBox
          label={post.flair === 'Question' ? 'Write an answer or a comment' : 'Write a comment'}
          submitLabel="Comment"
          anonymity={{ start: startAnonymous }}
          draftId={post.id}
          onSubmit={(body, isAnonymous) => addComment({ parentId: null, body, isAnonymous })}
        />
        {comments.length > 0 && (
          <div className="mt-5 border-t border-line pt-2">
            <CommentTree
              comments={comments}
              actions={{
                onVote: (comment, value) => thread.vote('comment', comment, value),
                onReply: addComment,
                onEdit: thread.editComment,
                onDelete: thread.deleteComment,
                onReport: (id) => setReporting({ kind: 'comment', id }),
                onAccept: post.isMine && post.flair === 'Question' ? thread.accept : undefined,
                acceptedId: post.acceptedCommentId,
                canDeleteAny: isAdmin,
                startAnonymous,
              }}
            />
          </div>
        )}
      </Card>

      {editing && <ComposeModal post={post} onClose={() => setEditing(false)} onSubmit={thread.editPost} />}
      {reporting && (
        <ReportModal
          subject={reporting.kind}
          onClose={() => setReporting(null)}
          onSubmit={(reason) => thread.report(reporting, reason)}
        />
      )}
    </div>
  )
}
