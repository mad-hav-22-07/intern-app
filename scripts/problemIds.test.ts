import { expect, test } from 'vitest'
import { PROBLEM_IDS } from '../shared/problemIds'
import { ALL_PROBLEMS } from '../src/data/problems'
import { SQL_PROBLEMS } from '../src/data/sql'

test('the leaderboard counts exactly the problems on the site', () => {
  const onTheSite = [...ALL_PROBLEMS, ...SQL_PROBLEMS].map((p) => p.id)
  expect(PROBLEM_IDS).toEqual(onTheSite.sort())
})
