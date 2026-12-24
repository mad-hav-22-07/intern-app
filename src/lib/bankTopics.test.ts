import { expect, test } from 'vitest'
import { QUESTION_BANK } from '@/data/questionBank'
import { ROLES } from '@/data/roles'
import { bankFor } from './bankTopics'

test.each(ROLES.map((r) => r.id))('every %s question is listed once, and borrowed ones come last', (role) => {
  const topics = bankFor(role).flatMap((part) => part.topics)
  const listed = topics.flatMap((t) => t.questions.map((q) => q.id))
  expect(listed.sort()).toEqual(QUESTION_BANK.filter((q) => q.roles.includes(role)).map((q) => q.id).sort())
  const borrowed = topics.map((t) => t.borrowed)
  expect(borrowed).toEqual([...borrowed].sort())
})

test('every quant and SDE topic has a part, so nothing lands under "More"', () => {
  expect([...bankFor('quant'), ...bankFor('sde')].filter((part) => part.title === 'More')).toEqual([])
})
