import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check } from 'lucide-react'
import { COMMENT_MAX, type CommentInput, type ForumComment } from '@shared/contracts/forum'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'
import { ActionsMenu } from '@/components/forum/ActionsMenu'
import { AnonToggle } from '@/components/forum/AnonToggle'
import { byline } from '@/components/forum/byline'
import { RichText } from '@/components/forum/RichText'
import { VoteControl } from '@/components/forum/VoteControl'
import { countReplies, type CommentNode } from '@/components/forum/replies'
import { useApp } from '@/context/AppContext'
import { useAboveKeyboard } from '@/hooks/useAboveKeyboard'
import { useAction } from '@/hooks/useForum'
import { useLeaving } from '@/hooks/useLeaving'
import { useRow } from '@/lib/keepFocus'
import { timeAgo } from '@/lib/time'
import { useUnsaved } from '@/lib/unsaved'
import { cn } from '@/lib/cn'

/** Deeper replies stop indenting, or a long argument would run off the page. */
const MAX_INDENT = 5

export type CommentActions = {
  onVote: (comment: ForumComment, value: 1 | -1) => Promise<void>
  onReply: (input: CommentInput, stop: AbortSignal) => Promise<unknown>
  onEdit: (id: string, body: string) => Promise<unknown>
  onDelete: (id: string) => Promise<unknown>
  onReport: (id: string) => void
  /** Only when the reader asked the question. */
  onAccept?: (id: string | null) => Promise<unknown>
  acceptedId: string | null
  /** The one they have just sent, which gets the focus. */
  sentId?: string
  canDeleteAny: boolean
  startAnonymous: boolean
}

type Draft = { body: string; anonymous: boolean }

function loadDraft(key: string): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as Draft | null
  } catch {
    return null
  }
}

/** The writing box for a new comment, a reply or an edit. Edits can't change who it is from. */
export function CommentBox({
  initial = '',
  label,
  submitLabel,
  onSubmit,
  onCancel,
  anonymity,
  draftId,
}: {
  initial?: string
  label: string
  submitLabel: string
  /** `stop` ends when the box goes away. A draft stays, so what is still waiting then must not be sent. */
  onSubmit: (body: string, isAnonymous: boolean, stop: AbortSignal) => Promise<unknown>
  onCancel?: () => void
  anonymity?: { start: boolean }
  /** The post or comment being answered. Unsent text is kept under it. */
  draftId?: string
}) {
  const { profile } = useApp()
  const draftKey = draftId && `ipd.comment.draft.${profile.rollNo}.${draftId}`
  const [saved] = useState(() => (draftKey ? loadDraft(draftKey) : null))
  const [body, setBody] = useState(saved?.body ?? initial)
  // Saved with the text, so an anonymous comment can't come back as a named one.
  const [anonymous, setAnonymous] = useState(saved?.anonymous ?? anonymity?.start ?? false)
  const [busy, setBusy] = useState(false)
  // A new comment starts as a small box, so the comments stay near the top.
  const [open, setOpen] = useState(Boolean(onCancel || body))
  const { error, run } = useAction()
  const leaving = useLeaving()

  useEffect(() => {
    if (!draftKey) return
    if (body.trim()) localStorage.setItem(draftKey, JSON.stringify({ body, anonymous }))
    else localStorage.removeItem(draftKey)
  }, [draftKey, body, anonymous])

  const box = useAboveKeyboard()
  // The browser starts at the front, and they go on writing at the end.
  useEffect(() => {
    if (onCancel) box.current!.querySelector('textarea')!.setSelectionRange(body.length, body.length)
  }, [])

  // An edit has no draft.
  useUnsaved(!draftKey && body !== initial)

  const tooLong = body.length > COMMENT_MAX
  const valid = Boolean(body.trim()) && !tooLong && !busy

  const submit = async () => {
    if (!valid) return
    setBusy(true)
    await run(async () => {
      await onSubmit(body, anonymous, leaving.current.signal)
      if (draftKey) localStorage.removeItem(draftKey)
      setBody('')
      onCancel?.()
    })
    setBusy(false)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      void submit()
    }
    if (e.key === 'Escape' && body === initial) onCancel?.()
  }

  return (
    <div ref={box} className="space-y-2 max-lg:scroll-mb-2">
      <Textarea
        rows={open ? 4 : 1}
        className={cn('block', !open && 'resize-none')}
        onFocus={() => setOpen(true)}
        autoFocus={Boolean(onCancel)}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={label}
        aria-label={label}
        aria-invalid={tooLong}
      />
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className={cn('flex items-center gap-2 max-sm:flex-wrap', !open && 'hidden')}>
        {anonymity && <AnonToggle value={anonymous} onChange={setAnonymous} name={profile.name} />}
        <div className="flex-1" />
        {body.length > COMMENT_MAX - 400 && (
          <span className={cn('text-xs tabular-nums', tooLong ? 'text-danger' : 'text-muted')}>
            {body.length}/{COMMENT_MAX}
          </span>
        )}
        {onCancel && (
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button size="sm" variant={onCancel ? 'secondary' : 'primary'} disabled={!valid} onClick={submit}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </div>
  )
}

const linkButton = 'text-xs text-muted transition-colors duration-150 hover:text-ink'

function CommentItem({ comment, actions, depth }: { comment: CommentNode; actions: CommentActions; depth: number }) {
  const [replying, setReplying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const { error, run } = useAction()
  const row = useRow()
  const block = useRef<HTMLDivElement>(null)
  const replyButton = useRef<HTMLButtonElement>(null)

  const isSent = actions.sentId === comment.id
  useEffect(() => {
    if (isSent) block.current!.focus()
  }, [isSent])

  /** A slow reply from the server must not take them away from what they went on to write somewhere else. */
  const isStillHere = () => document.activeElement === document.body || block.current?.contains(document.activeElement)

  const stopReplying = () => {
    if (isStillHere()) replyButton.current?.focus()
    setReplying(false)
  }
  const stopEditing = () => {
    if (isStillHere()) block.current!.focus()
    setEditing(false)
  }
  const remove = async () => {
    await actions.onDelete(comment.id)
    // With replies it stays, but its menu goes.
    if (isStillHere()) block.current?.focus()
  }

  const accepted = actions.acceptedId === comment.id
  const replyCount = countReplies(comment)

  return (
    <li ref={row} className={cn(depth > 0 && depth <= MAX_INDENT && 'ml-1.5 border-l border-line pl-6 max-sm:ml-0 max-sm:pl-3')}>
      <div ref={block} tabIndex={-1} className={cn('py-4', accepted && '-mx-3 my-2 rounded-xl bg-correct-soft px-3')}>
        <div className="flex min-h-7 items-center gap-2 text-xs text-muted max-sm:flex-wrap max-sm:gap-y-0">
          {comment.deleted ? (
            <span className="italic">This comment was removed.</span>
          ) : (
            <>
              <span className="wrap-anywhere font-medium text-ink">{byline(comment)}</span>
              <span className="shrink-0">
                {timeAgo(comment.createdAt)}
                {comment.editedAt && ', edited'}
              </span>
              {accepted && (
                <span className="flex shrink-0 items-center gap-1 font-medium text-correct">
                  <Check className="size-3.5" /> Accepted answer
                </span>
              )}
              <span className="flex-1" />
              {(comment.isMine || actions.canDeleteAny) && !editing && (
                <ActionsMenu
                  subject="comment"
                  onEdit={
                    comment.isMine
                      ? () => {
                          setEditing(true)
                          setCollapsed(false)
                        }
                      : undefined
                  }
                  onDelete={() => void run(remove)}
                />
              )}
            </>
          )}
        </div>

        {editing ? (
          <div className="mt-1">
            <CommentBox
              initial={comment.body}
              label="Edit your comment"
              submitLabel="Save"
              onCancel={stopEditing}
              onSubmit={(body) => actions.onEdit(comment.id, body)}
            />
          </div>
        ) : (
          <>
            {!comment.deleted && !collapsed && (
              <RichText className="mt-0.5 max-w-[80ch] text-sm leading-relaxed">{comment.body}</RichText>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-4 max-lg:mt-0 max-lg:gap-x-3 max-lg:gap-y-0">
              {!comment.deleted && !collapsed && (
                // On a phone the arrow is in the middle of 44 px. This way it starts where the text does.
                <div className="max-lg:-ml-3">
                  <VoteControl
                    score={comment.score}
                    myVote={comment.myVote}
                    onVote={(v) => run(() => actions.onVote(comment, v))}
                  />
                </div>
              )}
              {!collapsed && (
                <button ref={replyButton} onClick={() => setReplying((r) => !r)} aria-expanded={replying} className={linkButton}>
                  Reply
                </button>
              )}
              {replyCount > 0 && (
                <button onClick={() => setCollapsed((c) => !c)} aria-expanded={!collapsed} className={linkButton}>
                  {collapsed ? 'Show' : 'Hide'} {replyCount} {replyCount === 1 ? 'reply' : 'replies'}
                </button>
              )}
              {actions.onAccept && !comment.deleted && !collapsed && (
                <button
                  onClick={() => void run(async () => actions.onAccept?.(accepted ? null : comment.id))}
                  className={linkButton}
                >
                  {accepted ? 'Unmark as answer' : 'Mark as answer'}
                </button>
              )}
              {!comment.isMine && !comment.deleted && !collapsed && (
                <button
                  onClick={() => !comment.reportedByMe && actions.onReport(comment.id)}
                  aria-disabled={comment.reportedByMe}
                  className={cn(linkButton, 'aria-disabled:pointer-events-none')}
                >
                  {comment.reportedByMe ? 'Reported' : 'Report'}
                </button>
              )}
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="mt-1.5 text-xs text-danger">
            {error}
          </p>
        )}

        {replying && !editing && (
          <div className={cn('mt-3', collapsed && 'hidden')}>
            <CommentBox
              label={comment.deleted ? 'Reply to this thread' : `Reply to ${comment.author?.name ?? 'Anonymous'}`}
              submitLabel="Reply"
              anonymity={{ start: actions.startAnonymous }}
              draftId={comment.id}
              onCancel={stopReplying}
              onSubmit={(body, isAnonymous, stop) => actions.onReply({ parentId: comment.id, body, isAnonymous }, stop)}
            />
          </div>
        )}
      </div>

      {comment.replies.length > 0 && (
        <ul className={cn(collapsed && 'hidden')}>
          {comment.replies.map((r) => (
            <CommentItem key={r.id} comment={r} actions={actions} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  )
}

export function CommentTree({ comments, actions }: { comments: CommentNode[]; actions: CommentActions }) {
  return (
    <ul className="divide-y divide-line-soft">
      {comments.map((c) => (
        <CommentItem key={c.id} comment={c} actions={actions} depth={0} />
      ))}
    </ul>
  )
}
