import { useState } from 'react'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Menu, menuItem } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Modal'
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
  const [confirming, setConfirming] = useState(false)

  return (
    <>
      <Menu
        label={`Actions for this ${subject}`}
        trigger={<MoreHorizontal className="size-4" />}
        triggerClass="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        panelClass="right-0 mt-1 w-48 origin-top-right"
      >
        {onEdit && (
          <button type="button" onClick={onEdit} className={menuItem}>
            <Pencil className="size-4" /> Edit
          </button>
        )}
        <button type="button" onClick={() => setConfirming(true)} className={cn(menuItem, 'text-danger')}>
          <Trash2 className="size-4" /> Delete
        </button>
      </Menu>

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Delete this ${subject}?`}
        sub={subject === 'post' ? 'Its comments go with it. You can’t undo this.' : 'Replies to it stay. You can’t undo this.'}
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
    </>
  )
}
