import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

type Props = { title: string; sub: string }

export function LeaveDialog({ open, onStay, onLeave, ...text }: Props & { open: boolean; onStay: () => void; onLeave: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onStay}
      {...text}
      footer={
        <>
          <Button variant="ghost" onClick={onStay}>Stay</Button>
          <Button variant="danger" onClick={onLeave}>Leave</Button>
        </>
      }
    />
  )
}

/** While this is on the page, following a link, going back or closing the tab asks first. */
export function LeaveGuard(text: Props) {
  const blocker = useBlocker(true)

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  return (
    <LeaveDialog
      open={blocker.state === 'blocked'}
      onStay={() => blocker.reset?.()}
      onLeave={() => blocker.proceed?.()}
      {...text}
    />
  )
}
