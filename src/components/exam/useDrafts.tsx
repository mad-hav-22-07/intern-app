import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

export const draftKey = (owner: string, id: string) => `ipd.draft.${owner}.${id}`

/** What a student has written. With an owner it stays in this browser. A round has none, so it starts fresh. */
export function useDrafts(owner?: string) {
  const [typed, setTyped] = useState<Record<string, string>>({})

  return {
    read: (id: string) => typed[id] ?? (owner ? localStorage.getItem(draftKey(owner, id)) : null),
    write(id: string, text: string) {
      setTyped((all) => ({ ...all, [id]: text }))
      if (owner) localStorage.setItem(draftKey(owner, id), text)
    },
    clear(id: string) {
      setTyped(({ [id]: _, ...rest }) => rest)
      if (owner) localStorage.removeItem(draftKey(owner, id))
    },
  }
}

export type Drafts = ReturnType<typeof useDrafts>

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
