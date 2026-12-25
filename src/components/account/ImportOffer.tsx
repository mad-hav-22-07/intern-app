import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useWide } from '@/hooks/useWide'
import { clearBrowserProgress, readBrowserProgress, type BrowserProgress } from '@/lib/browserProgress'

/** Offers to move progress saved in this browser, from before accounts, into the account. */
export function ImportOffer({
  rollNo,
  onImport,
}: {
  rollNo: string
  onImport: (items: BrowserProgress) => Promise<void>
}) {
  const [found] = useState(readBrowserProgress)
  const [open, setOpen] = useState(found.count > 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const wide = useWide()

  useEffect(() => {
    if (found.count === 0) clearBrowserProgress()
  }, [found])

  async function copy() {
    setBusy(true)
    setError('')
    try {
      await onImport(found.items)
      clearBrowserProgress()
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again.')
    } finally {
      setBusy(false)
    }
  }

  function remove() {
    clearBrowserProgress()
    setOpen(false)
  }

  const things = found.count === 1 ? '1 finished item' : `${found.count} finished items`

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={`Copy your old progress to ${rollNo}?`}
      footer={
        <>
          <Button variant="ghost" onClick={remove} disabled={busy}>
            Delete it
          </Button>
          <Button variant="primary" onClick={copy} disabled={busy}>
            {busy ? 'Copying…' : 'Copy it'}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed">
        This browser has {things} saved from before accounts existed. If they’re yours, copy them. If
        someone else used this {wide ? 'laptop' : 'browser'}, delete them.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Copied items show as done but don’t add to your streak.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-xs text-danger">
          Nothing was copied. {error}
        </p>
      )}
    </Modal>
  )
}
