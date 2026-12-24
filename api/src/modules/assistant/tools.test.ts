import { afterAll, beforeAll, expect, test } from 'vitest'
import { roleId } from '@shared/contracts/common'
import { CODING_PROBLEMS } from '@/data/coding'
import { ROUNDS } from '@/data/interviews'
import { SQL_PROBLEMS } from '@/data/sql'
import { COMPANIES } from '../../../data/bluebook'
import { openLocalDb, type Db } from '../../db/client'
import { competitions } from '../../db/schema'
import { loadBluebook } from '../bluebook/seed'
import { bank } from '../exams/bank'
import { MATERIAL_KINDS } from './material'
import { lookUp, TOOLS } from './tools'

let db: Db
let close: () => Promise<void>
beforeAll(async () => {
  ;({ db, close } = await openLocalDb())
  await loadBluebook(db)
})
afterAll(() => close())

const ROOM = 6000
const read = (name: string, input: object, room = ROOM) => {
  const found = lookUp(db, name, input)
  if (!found) throw new Error(`${name} did not take ${JSON.stringify(input)}`)
  return found.read(room)
}
const doing = (name: string, input: object) => lookUp(db, name, input)?.doing

test('a comparison gets an entry of each company, under its own name', async () => {
  const query = { query: 'compare optiver, jpmc and jane street' }
  const text = await read('search_blue_book', query)
  for (const name of ['Optiver', 'JPMorgan', 'Jane Street']) expect(text).toContain(`{"company":"${name}`)
  expect(doing('search_blue_book', query)).toMatch(/^Reading the .*Optiver.* entries$/)
})

test('a search by words keeps to the branch and role it was given', async () => {
  const text = await read('search_blue_book', { query: 'group discussion', role: 'fmcg', branch: 'ME' })
  const found = text.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line))
  expect(found.length).toBeGreaterThan(1)
  for (const { role, openTo } of found) {
    expect(role).toBe('fmcg')
    expect(openTo === 'all branches' || openTo.includes('ME')).toBe(true)
  }
})

test('what we do not have is said, not left empty', async () => {
  expect(await read('search_blue_book', { query: 'hostel curfew' })).toBe('No entry matches.')
  expect(await read('upcoming_competitions', {})).toBe('None are listed right now.')
  expect(await read('prep_material', { kind: 'coding', role: 'fmcg' })).toMatch(/^Nothing in our coding problems/)
})

test('a count covers every entry, not only the ones a search returns', async () => {
  const right = COMPANIES.filter((c) => c.profile === 'quant' && (c.allBranches || c.depts.includes('ME'))).length
  expect(right).toBeGreaterThan(4)
  expect(await read('blue_book_numbers', { about: 'count', roles: ['quant'], branch: 'ME' })).toContain(
    `There are ${right} quant entries open to ME`,
  )
  expect(await read('blue_book_numbers', { about: 'cutoff', roles: ['consult'] })).toMatch(/^The median CGPA cutoff is 7.5/)
})

test('competitions come soonest first, with their date in India, and closed ones are left out', async () => {
  const listed = (id: string, days: number, roles: string[]) => ({
    id,
    title: `Contest ${id}`,
    org: 'Someone',
    source: 'Unstop',
    roles,
    startsAt: new Date(Date.UTC(2099, 0, 1 + days, 20)),
    timeLabel: 'Registration closes',
    tag: 'Contest',
    url: 'https://example.com/secret-link',
  })
  await db.insert(competitions).values(
    [listed('b', 5, ['quant']), listed('a', 1, ['quant']), listed('c', 2, ['core']), { ...listed('old', 0, ['quant']), startsAt: new Date(0) }] as (typeof competitions.$inferInsert)[],
  )
  const text = await read('upcoming_competitions', { role: 'quant' })
  expect(text.split('\n').map((line) => line.slice(0, 9))).toEqual(['Contest a', 'Contest b'])
  expect(text).toContain('Registration closes: 3 Jan 2099, 01:30 India time')
  await db.delete(competitions)
})

test('no tool returns an answer, a test, a solution, an interviewer\'s notes or a link', async () => {
  const kinds = Object.keys(MATERIAL_KINDS)
  const everything = [
    ...(await Promise.all(roleId.options.flatMap((role) => kinds.map((kind) => read('prep_material', { kind, role }, 1e6))))),
    ...(await Promise.all(roleId.options.map((role) => read('prep_material', { kind: 'bank', role, topic: 'a' }, 1e6)))),
    ...(await Promise.all(COMPANIES.map((c) => read('search_blue_book', { query: c.name }, 1e6)))),
  ].join('\n')
  const secrets = [
    ...Object.values(bank).flat().map((q) => q.text),
    ...CODING_PROBLEMS.flatMap((p) => [...p.statement, ...p.hints]),
    ...SQL_PROBLEMS.flatMap((p) => [p.schema, p.seed, p.hiddenSeed, ...p.statement]),
    ...Object.values(ROUNDS).flat().flatMap((r) => r.script.flatMap((s) => [s.q, ...(s.listeningFor ? [s.listeningFor] : [])])),
  ]
  expect(secrets.length).toBeGreaterThan(200)
  expect(secrets.filter((secret) => everything.includes(secret))).toEqual([])
  expect(everything).not.toMatch(/https?:\/\/|bb-\d{4}-/)
})

test('a result stops at a whole line when there is no more room', async () => {
  const lines = (await read('search_blue_book', { query: 'online test' }, 3000)).split('\n')
  for (const line of lines.filter((l) => l.startsWith('{'))) expect(() => JSON.parse(line)).not.toThrow()
  expect(lines.at(-1)).toMatch(/^\d+ more left out/)
  expect(lines.join('\n').length).toBeLessThan(3100)
})

test('nothing takes an id, so no tool can be pointed at a student', () => {
  const inputs = TOOLS.flatMap((one) => Object.keys(one.input_schema.properties as object))
  expect([...new Set(inputs)].sort()).toEqual(['about', 'branch', 'cgpa', 'find', 'kind', 'query', 'role', 'roles', 'season', 'topic'])
})
