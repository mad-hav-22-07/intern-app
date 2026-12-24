import type { Me } from '@shared/contracts/me'

export type Change = (me: Me) => Me

/**
 * The signed-in student's data. Each save shows at once, and saves are sent one at a time in the
 * order they were made, so quick clicks end where the last one left them. What pages see is the
 * server's last answer plus whatever is still unsent, so a failed save undoes itself.
 */
export function createAccount(initial: Me) {
  let confirmed = initial
  let visible = initial
  let unsent: Change[] = []
  let queue: Promise<unknown> = Promise.resolve()
  let closed = false
  const listeners = new Set<() => void>()

  const update = () => {
    visible = unsent.reduce((me, change) => change(me), confirmed)
    listeners.forEach((listener) => listener())
  }

  function inTurn(work: () => Promise<void>): Promise<void> {
    const result = queue.then(() => (closed ? undefined : work()))
    queue = result.catch(() => undefined)
    return result
  }

  return {
    get: () => visible,
    hasUnsent: () => unsent.length > 0,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },

    /** `settle` merges the server's answer. Rejects, after undoing the change, if the save fails. */
    save<T>(change: Change, send: () => Promise<T>, settle: (me: Me, reply: T) => Me): Promise<void> {
      unsent.push(change)
      update()
      return inTurn(async () => {
        try {
          const reply = await send()
          confirmed = settle(change(confirmed), reply)
        } finally {
          unsent = unsent.filter((c) => c !== change)
          update()
        }
      })
    },

    /** Takes the server's newer copy once earlier saves are in. Not a save, so `hasUnsent` ignores it. */
    refresh(load: () => Promise<Me>): Promise<void> {
      return inTurn(async () => {
        confirmed = await load()
        update()
      })
    },

    /** On sign-out, so nothing left in the queue is sent as the next student. */
    close() {
      closed = true
      listeners.clear()
    },
  }
}

export type Account = ReturnType<typeof createAccount>
