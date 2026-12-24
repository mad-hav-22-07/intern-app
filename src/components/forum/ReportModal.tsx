import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useAction } from '@/hooks/useForum'

const REASONS = [
  'Spam or selling something',
  'Abusive or targets someone',
  'Made-up experience',
  'Names an interviewer or breaks an NDA',
  'Something else',
]

export function ReportModal({
  subject,
  onClose,
  onSubmit,
}: {
  subject: 'post' | 'comment'
  onClose: () => void
  onSubmit: (reason: string) => Promise<unknown>
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const { error, run } = useAction()

  const submit = async () => {
    setBusy(true)
    await run(async () => {
      await onSubmit(reason)
      onClose()
    })
    setBusy(false)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Report this ${subject}`}
      sub="An admin will look at it. They won't see who reported it."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!reason || busy} onClick={submit}>
            {busy ? 'Sending…' : 'Send report'}
          </Button>
        </>
      }
    >
      <fieldset className="space-y-1">
        <legend className="mb-2 text-xs font-medium text-muted">What is wrong with it?</legend>
        {REASONS.map((r) => (
          <label key={r} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-surface-2">
            <input
              type="radio"
              name="reason"
              checked={reason === r}
              onChange={() => setReason(r)}
              className="size-4 accent-accent"
            />
            {r}
          </label>
        ))}
      </fieldset>
      {error && <p className="mt-3 text-xs text-danger">{error}</p>}
    </Modal>
  )
}
