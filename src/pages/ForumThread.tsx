import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Link2 } from 'lucide-react'
import type { CommentInput, Target } from '@shared/contracts/forum'
import { LoadError } from '@/components/friends/Status'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { BackLink, Missing, PageHeader, SectionTitle, Skeleton } from '@/components/ui/Page'
import { ActionsMenu } from '@/components/forum/ActionsMenu'
import { byline } from '@/components/forum/byline'
import { CommentBox, CommentTree } from '@/components/forum/CommentTree'
import { ComposeModal } from '@/components/forum/ComposeModal'
import type { CommentSort } from '@/components/forum/replies'
import { ReportModal } from '@/components/forum/ReportModal'
import { RichText } from '@/components/forum/RichText'
import { VoteControl } from '@/components/forum/VoteControl'
import { flairLabel, TOPIC_LABEL } from '@/data/forum'
import * as forumApi from '@/lib/forumApi'
import { keepFocus } from '@/lib/keepFocus'
import { timeAgo } from '@/lib/time'
import { useAction, useForumThread } from '@/hooks/useForum'
import { useWide } from '@/hooks/useWide'
import { useApp } from '@/context/AppContext'

const COLUMNS = 'grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_16rem] lg:grid-rows-[auto_1fr]'

export default function ForumThread() {
  const { postId = '' } = useParams<{ postId: string }>()
  return <Thread key={postId} postId={postId} />
}

function CopyLink() {
  const [label, setLabel] = useState('Copy link')
  const copy = () =>
    navigator.clipboard.writeText(window.location.href).then(
      () => setLabel('Link copied'),
      () => setLabel('Copy it from the address bar'),
    )
  return (
    <Button size="sm" onClick={copy} onBlur={() => setLabel('Copy link')}>
      <Link2 className="size-3.5" /> <span aria-live="polite">{label}</span>
    </Button>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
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
  const wide = useWide()
  /** The comment they have just sent. */
  const [sent, setSent] = useState<string>()

  const back = <BackLink to="/forum">Forum</BackLink>

  if (!data) {
    const gone = error?.status === 404 || error?.status === 400
    return (
      <>
        {back}
        {!error && (
          <div aria-label="Loading post">
            <Skeleton className="h-8 w-3/5" />
            <Skeleton className="mb-8 mt-2.5 h-4 w-64" />
            <div className={COLUMNS}>
              <div className="space-y-3">
                <Skeleton className="h-4" />
                <Skeleton className="h-4 w-5/6" />
              </div>
              <Skeleton className="h-40" />
            </div>
          </div>
        )}
        {gone && (
          <Missing
            title="There is no post at this address"
            sub="Its author or an admin may have deleted it, or the link is incomplete."
            to="/forum"
            action="Go to Forum"
          />
        )}
        {error && !gone && <LoadError message={`This post didn’t load. ${error.message}`} onRetry={thread.reload} />}
      </>
    )
  }

  const { post } = data
  // Someone already anonymous here shouldn't reveal themselves by forgetting the toggle.
  const startAnonymous = [post, ...data.comments].some((x) => x.isMine && !x.author)

  const addComment = async (input: CommentInput, stop: AbortSignal) => {
    const from = document.activeElement
    const { id } = await thread.addComment(input, stop)
    // The new comment takes the focus, unless they went on to something else while a slow server answered.
    if ([from, document.body].includes(document.activeElement)) setSent(id)
    // As for posts: friends would see this count go up just as an anonymous comment appears.
    if (!input.isAnonymous) logActivity('forum')
  }
  const deletePost = async () => {
    await forumApi.deletePost(postId)
    keepFocus()
    nav('/forum', { replace: true })
  }

  const menu = (post.isMine || isAdmin) && (
    <ActionsMenu
      subject="post"
      onEdit={post.isMine ? () => setEditing(true) : undefined}
      onDelete={() => void run(deletePost)}
    />
  )

  return (
    <article>
      {back}
      {error && (
        <div className="mb-6">
          <LoadError message={`This page has stopped updating. ${error.message}`} onRetry={thread.refresh} />
        </div>
      )}
      <PageHeader
        title={post.title}
        sub={`${byline(post)} · ${timeAgo(post.createdAt)}${post.editedAt ? ` · edited ${timeAgo(post.editedAt)}` : ''}`}
        actions={wide && menu}
      />

      <div className={COLUMNS}>
        <RichText className="max-w-[72ch] text-base leading-relaxed">{post.body}</RichText>

        <aside aria-label="About this post" className="row-span-2 text-sm">
          <dl className="divide-y divide-line-soft border-y border-line">
            <Fact label="Votes">
              <VoteControl
                score={post.score}
                myVote={post.myVote}
                onVote={(v) => run(() => thread.vote('post', post, v))}
              />
            </Fact>
            <Fact label="Topic">
              <Link to={`/forum?topic=${post.topic}`} className="link tap">{TOPIC_LABEL[post.topic]}</Link>
            </Fact>
            <Fact label="Type">{flairLabel(post.flair)}</Fact>
            {post.pinned && <Fact label="Pinned">To the top of the list</Fact>}
          </dl>
          <div className="mt-4 flex items-center gap-2">
            <CopyLink />
            {!post.isMine && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => !post.reportedByMe && setReporting({ kind: 'post', id: post.id })}
                // Not `disabled`: focus comes back here from the dialog.
                aria-disabled={post.reportedByMe}
                className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
              >
                {post.reportedByMe ? 'You reported this post' : 'Report post'}
              </Button>
            )}
            {!wide && <div className="ml-auto">{menu}</div>}
          </div>
          {postError && (
            <p role="alert" className="mt-3 text-xs text-danger">
              {postError}
            </p>
          )}
        </aside>

        <section className="mt-12 max-lg:mt-0">
          <SectionTitle
            right={
              post.commentCount > 1 && (
                <div className="w-36">
                  <Select
                    aria-label="Sort comments"
                    value={thread.sort}
                    onChange={(e) => thread.setSort(e.target.value as CommentSort)}
                  >
                    <option value="best">Best first</option>
                    <option value="new">Newest first</option>
                    <option value="old">Oldest first</option>
                  </Select>
                </div>
              )
            }
          >
            <span role="status">{post.commentCount} {post.commentCount === 1 ? 'comment' : 'comments'}</span>
          </SectionTitle>
          <CommentBox
            label={post.flair === 'Question' ? 'Write an answer or a comment' : 'Write a comment'}
            submitLabel="Comment"
            anonymity={{ start: startAnonymous }}
            draftId={post.id}
            onSubmit={(body, isAnonymous, stop) => addComment({ parentId: null, body, isAnonymous }, stop)}
          />
          {comments.length > 0 && (
            <div className="mt-6 border-t border-line">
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
                  sentId: sent,
                  canDeleteAny: isAdmin,
                  startAnonymous,
                }}
              />
            </div>
          )}
        </section>
      </div>

      {editing && <ComposeModal post={post} onClose={() => setEditing(false)} onSubmit={thread.editPost} />}
      {reporting && (
        <ReportModal
          subject={reporting.kind}
          onClose={() => setReporting(null)}
          onSubmit={(reason) => thread.report(reporting, reason)}
        />
      )}
    </article>
  )
}
