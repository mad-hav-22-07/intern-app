import { useEffect, useRef, useState } from 'react'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

/** Edit and delete for your own content. Admins get it without `onEdit` on everyone else's. */
export function ActionsMenu({
  onEdit,
  onDelete,
  subject,
}: {
  onEdit?: () => void
  onDelete: () => void
  subject: 'post' | 'comment'
}) {
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Actions for this ${subject}`}
        aria-expanded={open}
        className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"
      >
        <MoreHorizontal className="size-4" />
      </button>

      {open && (
        <div className="anim-pop absolute right-0 z-30 mt-1 w-48 origin-top-right overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-float">
          {onEdit && (
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onEdit()
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-ink transition-colors hover:bg-surface-2"
            >
              <Pencil className="size-3.5" /> Edit
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              // The dialog hands focus back to where it was, and this item is about to go.
              trigger.current?.focus()
              setOpen(false)
              setConfirming(true)
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-danger transition-colors hover:bg-danger/8"
          >
            <Trash2 className="size-3.5" /> Delete
          </button>
        </div>
      )}

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Delete this ${subject}?`}
        sub={subject === 'post' ? "Its comments go with it. You can't undo this." : "Replies to it stay. You can't undo this."}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirming(false)
                onDelete()
              }}
            >
              Delete {subject}
            </Button>
          </>
        }
      />
    </div>
  )
}
