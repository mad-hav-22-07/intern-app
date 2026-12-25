import type { News, Tabs } from './asker'

/** Joins the tabs of one student. The browser frees a lock by itself when its tab closes or crashes. */
export function joinTabs<T>(name: string): Tabs<T> & { leave: () => void } {
  const channel = new BroadcastChannel(name)
  return {
    alone: async (job, wait) =>
      await navigator.locks.request(name, { ifAvailable: !wait }, (lock) => (lock ? job() : undefined)),
    tell: (news) => channel.postMessage(news),
    hear(listener) {
      channel.onmessage = (e: MessageEvent<News<T>>) => listener(e.data)
    },
    leave: () => channel.close(),
  }
}

/** Something about this tab that the others can ask with `isRaised`. Returns what takes it back. */
export function raise(flag: string): () => void {
  let lower = () => {}
  const lowered = new Promise<void>((resolve) => (lower = resolve))
  // Only the tests' browser has no locks.
  void navigator.locks?.request(flag, { mode: 'shared' }, () => lowered)
  return lower
}

export async function isRaised(flag: string): Promise<boolean> {
  const { held = [] } = await navigator.locks.query()
  return held.some((lock) => lock.name === flag)
}
