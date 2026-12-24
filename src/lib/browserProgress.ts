import type { ItemKind } from '@shared/contracts/me'

/** What the site kept in the browser before accounts existed. */
const OLD_KEYS = ['session', 'profile', 'done', 'calendar', 'activity', 'goal', 'daily'].map((k) => `ipd.${k}.v1`)
const [, , DONE, CALENDAR, , , DAILY] = OLD_KEYS

/** Every new browser started with these already ticked, so they say nothing about the student. */
const PRE_TICKED = ['r-blind75', 'r-os', 'x-guide']

export type BrowserProgress = Partial<Record<ItemKind, string[]>>

/** Coding and SQL problems count as solved. Everything else in `done` is study material. */
export const doneKind = (id: string): 'problem' | 'resource' => (/^(cp|sq)-/.test(id) ? 'problem' : 'resource')

function readIds(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 120)
  } catch {
    return []
  }
}

export function readBrowserProgress(): { items: BrowserProgress; count: number } {
  const done = readIds(DONE).filter((id) => !PRE_TICKED.includes(id))
  const items = {
    resource: done.filter((id) => doneKind(id) === 'resource'),
    problem: done.filter((id) => doneKind(id) === 'problem'),
    // `c2`, `c4` and the like were sample listings, not real competitions.
    competition: readIds(CALENDAR).filter((id) => !/^c\d+$/.test(id)),
    daily: readIds(DAILY),
  }
  return { items, count: Object.values(items).flat().length }
}

export function clearBrowserProgress(): void {
  OLD_KEYS.forEach((key) => localStorage.removeItem(key))
}
