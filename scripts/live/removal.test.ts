import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { users } from '../../api/src/db/schema'
import { migrateAurora } from '../../api/src/db/client'
import { openTestAurora } from '../../api/test/aurora'
import type { Accounts } from './accounts'
import { addOthers, befriend, everyRow, finishPaper, idOf, post, students } from './others'
import { openRecord, removeAll } from './removal'
import { addPast, removeRows } from './rows'

// The real AWS database driver, on a database that has other students in it.
let aurora: Awaited<ReturnType<typeof openTestAurora>>
let folder: string
beforeEach(async () => {
  aurora = await openTestAurora()
  await migrateAurora(aurora.db)
  await addOthers(aurora.db)
  folder = mkdtempSync(join(tmpdir(), 'internapp-removal-'))
})
afterEach(async () => {
  await aurora.close()
  rmSync(folder, { recursive: true, force: true })
})

/** What a run leaves behind: the four testers, busy with each other. */
async function addTesterRows() {
  const { as, close } = await students(aurora.db)
  const [asha, bala, chitra, divya] = [as('zz24b101'), as('zz24b102'), as('zz24b103'), as('zz24b104')]
  const ids = { asha: await idOf(asha), bala: await idOf(bala), chitra: await idOf(chitra), divya: await idOf(divya) }
  await addPast(aurora.db, ids)
  await befriend(asha, bala)
  await chitra('POST', '/friends/requests', { userId: ids.asha })
  const question = await post(asha, 'A post by Asha')
  await post(chitra, 'An anonymous one', true)
  const answer = await bala<{ id: string }>('POST', `/forum/posts/${question.id}/comments`, { parentId: null, body: 'Two.', isAnonymous: false })
  await asha('POST', `/forum/posts/${question.id}/comments`, { parentId: answer.id, body: 'Thanks.', isAnonymous: false })
  await bala('PUT', '/forum/votes', { target: { kind: 'post', id: question.id }, value: 1 })
  await bala('POST', '/forum/reports', { target: { kind: 'post', id: question.id }, reason: 'Something else' })
  await finishPaper(bala)
  return { as, close, ids: Object.values(ids), question }
}

const accounts = ({ idOf = async () => null, remove = async () => undefined }: Partial<Accounts> = {}) => ({
  create: vi.fn(),
  idOf,
  remove: vi.fn(remove),
})

test("removes every row of the testers and leaves every other student's exactly as it was", async () => {
  const before = await everyRow(aurora.db)
  const { ids, close } = await addTesterRows()
  expect(await everyRow(aurora.db)).not.toEqual(before)

  expect(await removeRows(aurora.db, ids)).toMatchObject({
    removed: { students: 4, 'forum posts': 2, 'forum comments': 2, votes: 1, reports: 1, 'friendships and requests': 2, 'finished papers': 1 },
  })
  expect(await everyRow(aurora.db)).toEqual(before)
  await close()
})

test("another student's id removes nothing, even if it gets into the list", async () => {
  const before = await everyRow(aurora.db)
  const all = await aurora.db.select({ id: users.id }).from(users)
  expect(await removeRows(aurora.db, all.map((u) => u.id))).toEqual({ removed: {} })
  expect(await removeRows(aurora.db, [])).toEqual({ removed: {} })
  expect(await everyRow(aurora.db)).toEqual(before)
})

test.each(['an answer', 'a vote', 'a report', 'a friend request'])('with %s by another student on them, nothing is removed', async (what) => {
  const { as, ids, question, close } = await addTesterRows()
  const other = as('zz24b002')
  const target = { kind: 'post', id: question.id }
  if (what === 'an answer') await other('POST', `/forum/posts/${question.id}/comments`, { parentId: null, body: 'Mine.', isAnonymous: false })
  if (what === 'a vote') await other('PUT', '/forum/votes', { target, value: 1 })
  if (what === 'a report') await other('POST', '/forum/reports', { target, reason: 'Something else' })
  if (what === 'a friend request') await other('POST', '/friends/requests', { userId: ids[0] })
  const before = await everyRow(aurora.db)

  const removal = await removeRows(aurora.db, ids)
  expect(removal).toEqual({ keptFor: expect.stringContaining(what.split(' ').pop()!) })
  const { users: rows, ...rest } = await everyRow(aurora.db)
  const { users: _, ...restBefore } = before
  expect(rest).toEqual(restBefore)
  expect(rows).toHaveLength(7)
  expect((await aurora.db.select().from(users)).filter((u) => u.isAdmin)).toEqual([])
  await close()
})

test('a run that died is finished by the next one, from its file', async () => {
  const before = await everyRow(aurora.db)
  const { ids, close } = await addTesterRows()
  const file = join(folder, 'made', 'testers.json')
  const died = openRecord(file)
  for (const n of [0, 1, 2, 3]) died.add(`tester-${n}`)
  for (const n of [0, 1, 2]) died.setId(`tester-${n}`, ids[n])
  died.add('a-sign-up')

  // The fourth was made in the moment it died, so only Cognito knows its id.
  const cognito = accounts({ idOf: async (username) => (username === 'tester-3' ? ids[3] : null) })
  const { lines, done } = await removeAll(openRecord(file), cognito, aurora.db, 0)
  expect(done).toBe(true)
  expect(lines.join('\n')).toContain('4 testers and 1 unfinished sign-up')
  expect(cognito.remove.mock.calls.flat()).toEqual(['tester-0', 'tester-1', 'tester-2', 'tester-3', 'a-sign-up'])
  expect(await everyRow(aurora.db)).toEqual(before)
  expect(openRecord(file).entries()).toEqual([])
  await close()
})

test('an account AWS would not remove stays in the file, and the rows still go', async () => {
  const before = await everyRow(aurora.db)
  const { ids, close } = await addTesterRows()
  const record = openRecord(join(folder, 'testers.json'))
  ids.forEach((id, n) => {
    record.add(`tester-${n}`)
    record.setId(`tester-${n}`, id)
  })
  const refusing = accounts({ remove: async (username) => { if (username === 'tester-1') throw new Error('Busy') } })
  const { lines, done } = await removeAll(record, refusing, aurora.db, 0)
  expect(done).toBe(false)
  expect(lines.join('\n')).toContain('Account tester-1 ... NOT removed: Busy')
  expect(openRecord(join(folder, 'testers.json')).entries()).toHaveLength(4)
  expect(await everyRow(aurora.db)).toEqual(before)
  await close()
})
