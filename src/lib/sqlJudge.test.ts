import openSqlite from '@sqlite.org/sqlite-wasm'
import { beforeEach, expect, test, vi } from 'vitest'
import { SQL_PROBLEM_MAP, SQL_PROBLEMS } from '@/data/sql'
import { SQL_SOLUTIONS } from '../../scripts/solutions/sql'
import { askEngine } from './engine'
import { runScript } from './sqlite'
import { runSql, submitSql } from './sqlJudge'

// The real SQLite, without the browser's worker around it.
vi.mock('./engine', () => ({ askEngine: vi.fn() }))
const engine = vi.mocked(askEngine)
const sqlite = await openSqlite()
beforeEach(() => {
  engine.mockImplementation(async (_file, question) => {
    const { setup, query } = question as { setup: string; query: string }
    return { answer: runScript(sqlite, setup, query) as never }
  })
})

const problem = SQL_PROBLEM_MAP['sq-shortlisted-companies']
const run = async (query: string) => (await runSql(problem, query)).visible

test.each(SQL_PROBLEMS)('$id: the solution is accepted, and what the editor opens with is not', async (p) => {
  expect(await submitSql(p, SQL_SOLUTIONS[p.id])).toMatchObject({ solved: true, hidden: { verdict: 'accepted' } })
  expect((await runSql(p, p.starter)).visible.verdict).toBe('wrong')
})

test.each([
  ['sq-popular-branches', 'counts students, not offers', 'SELECT branch, COUNT(*) FROM students GROUP BY branch HAVING COUNT(*) > 1'],
  ['sq-popular-branches', 'keeps a branch with one offer', 'SELECT branch, COUNT(*) FROM offers o JOIN students s ON s.id = o.student_id GROUP BY branch'],
  ['sq-above-average-cgpa', 'compares with a number worked out by hand', 'SELECT name, cgpa FROM students WHERE cgpa > 8.34'],
  ['sq-same-company-batchmates', 'puts the lower id first, not the earlier name', 'SELECT a.name, b.name, a.company FROM offers a JOIN offers b ON a.company = b.company AND a.student_id < b.student_id'],
  ['sq-rank-by-package', 'keeps the best package of any branch', 'SELECT name, branch, package_lpa FROM students s JOIN offers o ON o.student_id = s.id WHERE package_lpa IN (SELECT MAX(package_lpa) FROM students s JOIN offers o ON o.student_id = s.id GROUP BY branch)'],
])('%s: a query that %s passes on the visible rows at most', async (id, _what, query) => {
  expect((await submitSql(SQL_PROBLEM_MAP[id], query)).solved).toBe(false)
})

test.each([
  ['sq-popular-branches', 'a count that is a decimal', 'SELECT branch, SUM(1.0) FROM offers o JOIN students s ON s.id = o.student_id GROUP BY branch HAVING SUM(1.0) > 1'],
  ['sq-rank-by-package', 'packages without decimals', 'SELECT name, branch, CAST(package_lpa AS INTEGER) FROM offers o JOIN students s ON s.id = o.student_id WHERE (branch, package_lpa) IN (SELECT branch, MAX(package_lpa) FROM offers o JOIN students s ON s.id = o.student_id GROUP BY branch)'],
  ['sq-students-without-offers', 'NOT IN in place of a join', 'SELECT name FROM students WHERE id NOT IN (SELECT student_id FROM offers)'],
  ['sq-same-company-batchmates', 'MIN and MAX in place of a comparison', 'SELECT DISTINCT MIN(a.name, b.name), MAX(a.name, b.name), company FROM offers a JOIN offers b USING (company) WHERE a.student_id <> b.student_id'],
])('%s: %s is right too', async (id, _what, query) => {
  expect((await submitSql(SQL_PROBLEM_MAP[id], query)).solved).toBe(true)
})

test('values are SQLite’s text, and NULL is not the same as empty or as the word', async () => {
  const query = `SELECT 24.0, 24, 10 / 4, 0.1 + 0.2, NULL, '', "text"`
  expect(await run(query)).toMatchObject({ rows: [['24.0', '24', '2', '0.3', null, '', 'text']] })
})

test('the columns are the student’s own, even when no row comes back', async () => {
  const { verdict, columns, rows } = await run('SELECT company, student_id AS id FROM shortlists WHERE 1 = 0')
  expect({ verdict, columns, rows }).toEqual({ verdict: 'wrong', columns: ['company', 'id'], rows: [] })
})

test('with several SELECTs the last one is the answer, and a comment after it is fine', async () => {
  const query = `SELECT * FROM students;\n${SQL_SOLUTIONS[problem.id]}\n-- done`
  expect((await submitSql(problem, query)).solved).toBe(true)
})

test('a mistake gives SQLite’s own message', async () => {
  expect(await run('SELECT nam FROM students')).toMatchObject({ verdict: 'error', message: 'no such column: nam' })
})

test('a query can’t fill the memory or the page, or open another database', async () => {
  const endless = (value: string) => `WITH RECURSIVE t(x) AS (SELECT ${value} UNION ALL SELECT ${value} FROM t) SELECT x FROM t`
  expect((await run(endless('1'))).message).toMatch(/returns too much/)
  expect((await run(`${endless('randomblob(500000)')} ORDER BY x`)).message).toBe('out of memory')
  expect((await run(`ATTACH 'file:other' AS other`)).message).toMatch(/too many attached databases/)
})

test('SQLite not loading is never a wrong answer, and running too long is', async () => {
  engine.mockResolvedValue({ stopped: 'loading' })
  expect((await run('SELECT 1')).verdict).toBe('judge-down')
  engine.mockResolvedValue({ stopped: 'time' })
  expect((await run('SELECT 1')).verdict).toBe('timeout')
})
