import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

/** While this is on the page, following a link, going back or closing the tab asks first. */
export function LeaveGuard(text: { title: string; sub: string }) {
  const blocker = useBlocker(true)
  const stay = () => blocker.reset?.()

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  return (
    <Modal
      open={blocker.state === 'blocked'}
      onClose={stay}
      {...text}
      footer={
        <>
          <Button variant="ghost" onClick={stay}>Stay</Button>
          <Button variant="danger" onClick={() => blocker.proceed?.()}>Leave</Button>
        </>
      }
    />
  )
}
