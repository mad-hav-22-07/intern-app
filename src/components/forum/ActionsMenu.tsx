import { useEffect, useRef, useState } from 'react'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { cn } from '@/lib/cn'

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
      setConfirming(false)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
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
              if (!confirming) return setConfirming(true)
              setOpen(false)
              onDelete()
            }}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-danger transition-colors',
              confirming ? 'bg-danger/10 font-medium' : 'hover:bg-danger/8',
            )}
          >
            <Trash2 className="size-3.5" /> {confirming ? `Yes, delete this ${subject}` : 'Delete'}
          </button>
        </div>
      )}
    </div>
  )
}
