import { sql } from 'drizzle-orm'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/app'
import { verifyDevToken } from '../src/auth'
import { openLocalDb } from '../src/db/client'
import { users } from '../src/db/schema'
import { describeError } from '../src/error-log'

let lines: string[]
let database: Awaited<ReturnType<typeof openLocalDb>>
let app: Awaited<ReturnType<typeof buildApp>>
beforeEach(async () => {
  lines = []
  database = await openLocalDb()
  app = await buildApp({ db: database.db, verify: verifyDevToken }, { write: (line) => lines.push(line) })
})
afterEach(async () => {
  await app.close()
  await database.close()
})

const POST = {
  title: 'Is the bond at Acme legal?',
  body: 'They asked me to sign for\n    at least two years.',
  topic: 'general',
  flair: 'Question',
  isAnonymous: true,
}
const post = () =>
  app.inject({ method: 'POST', url: '/api/forum/posts', payload: POST, headers: { authorization: 'Bearer dev.me23b000' } })

async function errorsAfter(breakIt: string) {
  expect((await post()).statusCode).toBeLessThan(300)
  await database.db.execute(sql.raw(breakIt))
  lines = []
  expect((await post()).statusCode).toBe(500)
  const [{ id }] = await database.db.select({ id: users.id }).from(users)
  const errors = lines.filter((line) => JSON.parse(line).level >= 50)
  expect(errors).toHaveLength(1)
  return { log: lines.join(''), error: JSON.parse(errors[0]), id }
}

test('a failed anonymous post leaves neither its author nor its text in the log', async () => {
  const { log, error, id } = await errorsAfter('alter table forum_posts rename column body to moved')
  for (const secret of [id, 'Acme', 'two years', 'me23b000']) expect(log.toLowerCase()).not.toContain(secret.toLowerCase())
  // What is left still says what to fix, and where.
  expect(error.err.message).toContain('42703')
  expect(error.err.query).toMatch(/insert into "forum_posts".*\$1/)
  expect(error.err.stack).toContain('modules/forum')
})

test("the database's own reply, which quotes the row, stays out too", async () => {
  const { log, error, id } = await errorsAfter(
    'create unique index one_post on forum_posts (author_id, title)',
  )
  for (const secret of [id, 'Acme']) expect(log).not.toContain(secret)
  expect(error.err).toMatchObject({ constraint: 'one_post', message: expect.stringContaining('23505') })
})

test("Aurora's error is described by its code, wherever it sits", () => {
  const aurora = Object.assign(new Error('ERROR: duplicate key; Detail: Key (author_id)=(secret-1) exists.; SQLState: 23505'), {
    name: 'DatabaseErrorException',
  })
  for (const error of [aurora, new Error('Saving secret-1 failed', { cause: aurora })]) {
    const described = JSON.stringify(describeError(error))
    expect(described).toContain('23505')
    expect(described).not.toContain('secret-1')
  }
})

test('any other error keeps its message, logged alone or beside other fields', () => {
  app.log.error(new Error('Cognito is away'))
  app.log.error({ err: new Error('Cognito is away') }, 'Signing in failed')
  expect(lines.map((line) => JSON.parse(line).err.message)).toEqual(['Cognito is away', 'Cognito is away'])
})
