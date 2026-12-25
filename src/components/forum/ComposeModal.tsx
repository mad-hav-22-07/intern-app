import { useEffect, useState } from 'react'
import {
  BODY_MAX,
  FLAIRS,
  TITLE_MAX,
  TITLE_MIN,
  type ForumPost,
  type PostInput,
  type TopicId,
} from '@shared/contracts/forum'
import { Button } from '@/components/ui/Button'
import { Input, Label, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { AnonToggle } from '@/components/forum/AnonToggle'
import { flairLabel, TOPICS } from '@/data/forum'
import { useApp } from '@/context/AppContext'
import { useAction } from '@/hooks/useForum'
import { useLeaving } from '@/hooks/useLeaving'
import { useWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'

const EMPTY: PostInput = { title: '', body: '', topic: 'general', flair: 'Question', isAnonymous: false }

function loadDraft(key: string): PostInput {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
  } catch {
    return EMPTY
  }
}

/**
 * Writes a new post, or edits `post`. An edit can't switch anonymity: it would reveal a name
 * someone chose to hide, or hide one that others have already replied to.
 */
export function ComposeModal({
  post,
  onClose,
  onSubmit,
}: {
  post?: ForumPost
  onClose: () => void
  /** `stop` ends when the dialog closes. Its draft stays, so a post that is still waiting must not be sent after that. */
  onSubmit: (input: PostInput, stop: AbortSignal) => Promise<unknown>
}) {
  const { profile } = useApp()
  // One draft per student, so the next person on a shared laptop can't read it.
  const draftKey = `ipd.forum.draft.${profile.rollNo}`
  const [draft, setDraft] = useState<PostInput>(() =>
    post
      ? { title: post.title, body: post.body, topic: post.topic, flair: post.flair as PostInput['flair'], isAnonymous: false }
      : loadDraft(draftKey),
  )
  const [busy, setBusy] = useState(false)
  const { error, run } = useAction()
  const leaving = useLeaving()
  const wide = useWide()

  useEffect(() => {
    if (!post) localStorage.setItem(draftKey, JSON.stringify(draft))
  }, [draft, draftKey, post])

  const set = <K extends keyof PostInput>(key: K, value: PostInput[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const title = draft.title.trim()
  const titleShort = title.length > 0 && title.length < TITLE_MIN
  const titleLong = title.length > TITLE_MAX
  const bodyLong = draft.body.length > BODY_MAX
  const valid = title.length >= TITLE_MIN && !titleLong && Boolean(draft.body.trim()) && !bodyLong && !busy

  const submit = async () => {
    setBusy(true)
    await run(async () => {
      await onSubmit(draft, leaving.current.signal)
      if (!post) localStorage.removeItem(draftKey)
      onClose()
    })
    setBusy(false)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={post ? 'Edit post' : 'New post'}
      sub={
        post
          ? 'The post will be marked as edited.'
          : draft.isAnonymous
            ? 'Nobody on the site will see your name or roll number, not even admins. It won’t count toward your streak, because friends can see that.'
            : 'Your name and roll number will show on the post.'
      }
      wide
      footer={
        <>
          {!post && (
            <AnonToggle value={draft.isAnonymous} onChange={(v) => set('isAnonymous', v)} name={profile.name} />
          )}
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!valid} onClick={submit}>
            {busy ? 'Saving…' : post ? 'Save changes' : 'Post'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Topic</Label>
            <Select aria-label="Topic" value={draft.topic} onChange={(e) => set('topic', e.target.value as TopicId)}>
              {TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Type</Label>
            <Select
              aria-label="Type"
              value={draft.flair}
              onChange={(e) => set('flair', e.target.value as PostInput['flair'])}
            >
              {FLAIRS.map((f) => (
                <option key={f} value={f}>
                  {flairLabel(f)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <Label
            hint={
              <span className={cn((titleShort || titleLong) && 'text-danger')}>
                {titleShort ? `At least ${TITLE_MIN} characters` : `${title.length}/${TITLE_MAX}`}
              </span>
            }
          >
            Title
          </Label>
          <Input
            aria-label="Title"
            autoFocus={wide}
            value={draft.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="Optiver quant round: what came up"
            aria-invalid={titleShort || titleLong}
          />
        </div>

        <div>
          <Label
            hint={
              <span className={cn(bodyLong && 'text-danger')}>
                {draft.body.length}/{BODY_MAX}
              </span>
            }
          >
            Body
          </Label>
          <Textarea
            aria-label="Body"
            rows={9}
            value={draft.body}
            onChange={(e) => set('body', e.target.value)}
            placeholder="Which rounds there were, what was asked, and what you would do differently"
            aria-invalid={bodyLong}
          />
        </div>

        <p className="text-xs leading-relaxed text-muted">
          Leave out interviewers' names and anything covered by an NDA. Admins remove spam, sales and made-up experiences.
          {!post && ` If you close this, your draft stays ${wide ? 'on this laptop' : 'in this browser'}.`}
        </p>
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
