import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { Db } from '../../api/src/db/client'
import type { Accounts } from './accounts'
import { removeRows } from './rows'

/** How the usernames of the four testers start. A sign-up through the form picks its own. */
export const TESTER = 'tester-'

type Entry = { username: string; id?: string }

/**
 * The accounts a run made, kept in a file until they are removed. If the laptop dies halfway, the next run
 * still knows them. It holds no password.
 */
export function openRecord(file: string) {
  let entries: Entry[] = []
  try {
    entries = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const save = () => {
    mkdirSync(dirname(file), { recursive: true })
    if (entries.length) writeFileSync(file, JSON.stringify(entries))
    else rmSync(file, { force: true })
  }
  return {
    entries: () => entries,
    /** Call it before the account is made, so there is never one we don't know about. */
    add(username: string) {
      entries.push({ username })
      save()
    },
    setId(username: string, id: string) {
      entries = entries.map((e) => (e.username === username ? { username, id } : e))
      save()
    },
    clear() {
      entries = []
      save()
    },
  }
}

export type AccountRecord = ReturnType<typeof openRecord>

/** Removes what the record names and returns what to print. `done` is false if anything is left. */
export async function removeAll(record: AccountRecord, accounts: Accounts, db: Db, settleMs = 2000) {
  const lines: string[] = []
  let done = true
  const failed = (what: string, error: unknown) => {
    done = false
    lines.push(`  ${what} ... NOT removed: ${(error as Error).message}`)
  }

  // First the ids, because an account that is gone can't tell us its id.
  for (const { username, id } of record.entries()) {
    if (id) continue
    const found = await accounts.idOf(username).catch((error) => failed(`Account ${username}`, error))
    if (found) record.setId(username, found)
  }
  const entries = record.entries()
  const results = await Promise.allSettled(entries.map(({ username }) => accounts.remove(username)))
  results.forEach((result, i) => {
    if (result.status === 'rejected') failed(`Account ${entries[i].username}`, result.reason)
  })
  const gone = entries.filter((_, i) => results[i].status === 'fulfilled')
  const testers = gone.filter(({ username }) => username.startsWith(TESTER)).length
  lines.push(`  Accounts: ${testers} testers and ${gone.length - testers} unfinished sign-up`)

  const ids = entries.flatMap(({ id }) => id ?? [])
  try {
    const removal = await removeRows(db, ids)
    if ('keptFor' in removal) {
      done = false
      lines.push(
        `  Database rows ... NOT removed, because ${removal.keptFor} by another student would have gone with them.`,
        '    The accounts are gone, so nobody can sign in as a tester. Ask a developer to look at the rows of ZZ24B101 to ZZ24B104.',
      )
    } else {
      const rows = Object.entries(removal.removed).filter(([, count]) => count)
      lines.push(`  Database rows: ${rows.map(([what, count]) => `${what} ${count}`).join(', ') || 'none were there'}`)
      // A request still on its way when the browser closed could have made a row again.
      await wait(settleMs)
      const again = await removeRows(db, ids)
      if ('keptFor' in again) throw new Error('a tester came back while this ran')
    }
  } catch (error) {
    failed('Database rows', error)
  }
  if (done) record.clear()
  return { lines, done }
}
