import { sql } from 'drizzle-orm'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/app'
import { verifyDevToken } from '../src/auth'
import { migrateAurora, openLocalDb } from '../src/db/client'
import { users } from '../src/db/schema'
import { describeError } from '../src/error-log'
import { openTestAurora } from './aurora'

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

test('the database’s own reply, which quotes the row, stays out too', async () => {
  const { log, error, id } = await errorsAfter(
    'create unique index one_post on forum_posts (author_id, title)',
  )
  for (const secret of [id, 'Acme']) expect(log).not.toContain(secret)
  expect(error.err).toMatchObject({ constraint: 'one_post', message: expect.stringContaining('23505') })
})

test('Aurora’s error is described by its code, wherever it sits', () => {
  const aurora = Object.assign(new Error('ERROR: duplicate key; Detail: Key (author_id)=(secret-1) exists.; SQLState: 23505'), {
    name: 'DatabaseErrorException',
  })
  for (const error of [aurora, new Error('Saving secret-1 failed', { cause: aurora })]) {
    const described = JSON.stringify(describeError(error))
    expect(described).toContain('23505')
    expect(described).not.toContain('secret-1')
  }
})

test('the same post failing on Aurora leaves nothing of it either', async () => {
  const aurora = await openTestAurora()
  const live = await buildApp({ db: aurora.db, verify: verifyDevToken }, { write: (line) => lines.push(line) })
  try {
    await migrateAurora(aurora.db)
    await aurora.db.execute(sql.raw('create unique index one_post on forum_posts (author_id, title)'))
    const send = () =>
      live.inject({ method: 'POST', url: '/api/forum/posts', payload: POST, headers: { authorization: 'Bearer dev.me23b000' } })
    expect((await send()).statusCode).toBeLessThan(300)
    expect((await send()).statusCode).toBe(500)
    const [{ id }] = await aurora.db.select({ id: users.id }).from(users)
    const log = lines.join('')
    expect(log).toContain('DatabaseErrorException')
    for (const secret of [id, 'Acme', 'two years', 'me23b000']) expect(log.toLowerCase()).not.toContain(secret.toLowerCase())
  } finally {
    await live.close()
    await aurora.close()
  }
  // It sets up a database of its own, which gets the same time in `hookTimeout`.
}, 30_000)

const thrownBy = (work: () => unknown) => {
  try {
    work()
  } catch (error) {
    return error
  }
}
const refusedRow = Object.assign(new Error('Key (author_id)=(secret-1) exists.'), { severity: 'ERROR', code: '23505' })
const circle = new Error('Saving secret-1 failed', { cause: refusedRow })
refusedRow.cause = circle

test.each<[string, unknown]>([
  ['a database error far down', [1, 2, 3, 4, 5, 6].reduce<Error>((cause) => new Error('Saving secret-1 failed', { cause }), refusedRow)],
  ['a database error among several', new AggregateError([new Error('x'), refusedRow], 'secret-1 and one more failed')],
  ['errors that name each other', circle],
  ['text that is not JSON', thrownBy(() => JSON.parse('secret-1 {'))],
  ['a header with a line break', thrownBy(() => new Headers({ authorization: 'Bearer secret-1\nx' }))],
  ['a value of the wrong type', thrownBy(() => Buffer.alloc('secret-1' as never))],
  ['extra fields on an error', Object.assign(new Error('failed'), { params: ['secret-1'] })],
  ['something thrown that is no error', { body: 'secret-1' }],
])('%s is logged without what it quotes', async (_name, thrown) => {
  app.log.error({ err: thrown })
  app.log.error({ err: thrown }, 'Failed')
  if (thrown instanceof Error) app.log.error(thrown)
  const failing = await buildApp({ db: database.db, verify: verifyDevToken }, { write: (line) => lines.push(line) })
  failing.get('/fails', async () => {
    throw thrown
  })
  const reply = await failing.inject('/fails')
  expect(reply.statusCode).toBe(500)
  expect(lines.length).toBeGreaterThanOrEqual(3)
  expect(lines.join('') + reply.body).not.toContain('secret-1')
  await failing.close()
})

test('any other error keeps its message, logged alone or beside other fields', () => {
  app.log.error(new Error('Cognito is away'))
  app.log.error({ err: new Error('Cognito is away') }, 'Signing in failed')
  expect(lines.map((line) => JSON.parse(line).err.message)).toEqual(['Cognito is away', 'Cognito is away'])
})
