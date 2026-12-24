import { afterEach, expect, test, vi } from 'vitest'
import { SQL_PROBLEM_MAP } from '@/data/sql'
import { runSql } from './sqlJudge'

const problem = SQL_PROBLEM_MAP['sq-shortlisted-companies']
afterEach(() => vi.unstubAllGlobals())

function judgeReplies(reply: Response | object) {
  const fetch = vi.fn(async (url: string, _init?: { body: string }) => {
    if (url.endsWith('/languages')) return Response.json([{ id: 82 }])
    return reply instanceof Response ? reply : Response.json(reply)
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
const prints = (stdout: string) => judgeReplies({ stdout, status: { id: 3, description: 'Accepted' } })

test('reports the columns the student chose, in their order', async () => {
  prints('company|name~#~\nAthena Systems|Ananya~#~\n')
  const { visible } = await runSql(problem, 'SELECT company, name FROM shortlists;')
  expect(visible).toMatchObject({
    verdict: 'wrong',
    columns: ['company', 'name'],
    rows: [['Athena Systems', 'Ananya']],
  })
})

test('accepts the right rows in any order, under a column name with a line break in it', async () => {
  const rows = problem.expected.rows.map((r) => `${r.join('|')}~#~\n`).reverse()
  prints(`name|CASE WHEN 1\nTHEN company END~#~\n${rows.join('')}`)
  expect((await runSql(problem, 'SELECT …')).solved).toBe(true)
})

test('a query that returns nothing is wrong, not an error', async () => {
  prints('')
  expect((await runSql(problem, 'SELECT …')).visible).toMatchObject({ verdict: 'wrong', columns: [], rows: [] })
})

test('a judge that fails is never a wrong answer', async () => {
  judgeReplies(new Response('', { status: 502 }))
  expect((await runSql(problem, 'SELECT …')).visible.verdict).toBe('judge-down')
})
