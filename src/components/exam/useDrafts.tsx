import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

/**
 * What a student has written, by draft id. With an owner it is also kept in this browser, so leaving
 * the page or reloading loses nothing. Rounds have no owner and always begin from the starter.
 */
export function useDrafts(owner?: string) {
  const [typed, setTyped] = useState<Record<string, string>>({})
  const key = (id: string) => `ipd.draft.${owner}.${id}`

  return {
    read: (id: string) => typed[id] ?? (owner ? localStorage.getItem(key(id)) : null),
    write(id: string, text: string) {
      setTyped((all) => ({ ...all, [id]: text }))
      if (owner) localStorage.setItem(key(id), text)
    },
    clear(id: string) {
      setTyped(({ [id]: _, ...rest }) => rest)
      if (owner) localStorage.removeItem(key(id))
    },
  }
}

/** Shown once something has been written. */
export function ResetButton({ what, onReset }: { what: string; onReset: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setAsking(true)}>Reset</Button>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title={`Go back to the starter ${what}?`}
        sub="What you have written for this problem will be deleted."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>Keep mine</Button>
            <Button variant="danger" onClick={() => { setAsking(false); onReset() }}>Reset</Button>
          </>
        }
      />
    </>
  )
}
