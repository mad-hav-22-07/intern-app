import { expect, test } from 'vitest'
import { CASES } from '@/data/cases'
import { CODING_PROBLEMS } from '@/data/coding'
import { ROLES } from '@/data/roles'
import { SQL_PROBLEMS } from '@/data/sql'
import { linksAround, practiceFor } from './practiceTopics'

const everything = [...CODING_PROBLEMS, ...SQL_PROBLEMS, ...CASES].map((p) => p.id).sort()

test.each(ROLES.map((r) => r.id))('%s has topics of its own, and can reach every problem exactly once', (role) => {
  const { own, rest } = practiceFor(role)
  expect(own.length).toBeGreaterThan(0)
  for (const topic of own) expect(topic.items.length, topic.title).toBeGreaterThan(0)
  expect([...own, ...rest].flatMap((t) => t.items.map((p) => p.id)).sort()).toEqual(everything)
})

test('every problem has a heading, so a new topic has to be given a place', () => {
  const headings = new Set(practiceFor('sde').own.map((t) => t.title))
  const coding = practiceFor().rest.flatMap((t) => t.items).filter((p) => p.type !== 'cases')
  expect(coding.filter((p) => !headings.has(p.heading)).map((p) => p.id)).toEqual([])
})

test('quant gets its own coding problems and guesstimates, and consulting gets cases first', () => {
  const quant = practiceFor('quant').own.flatMap((t) => t.items)
  const tagged = CODING_PROBLEMS.filter((p) => p.roles.includes('quant')).map((p) => p.id)
  expect(quant.filter((p) => p.type === 'code').map((p) => p.id).sort()).toEqual(tagged.sort())
  expect(new Set(quant.filter((p) => p.type === 'cases').map((p) => p.heading))).toEqual(new Set(['Guesstimates']))

  const consult = practiceFor('consult')
  expect(consult.own.flatMap((t) => t.items).every((p) => p.type === 'cases')).toBe(true)
  expect(consult.rest.map((t) => t.title)).toEqual(['Coding', 'SQL'])
})

test('the arrows follow the list of the role, and the way back opens where the problem is listed', () => {
  expect(linksAround('sq-shortlisted-companies', 'sde').listHref).toBe('/practice')
  expect(linksAround('sq-shortlisted-companies', 'quant').listHref).toBe('/practice?topic=sql')

  const cases = practiceFor('consult').own.flatMap((t) => t.items)
  expect(linksAround(cases[0].id, 'consult')).toEqual({ listHref: '/practice', previousHref: undefined, nextHref: cases[1].href })
  expect(linksAround(cases.at(-1)!.id, 'consult').nextHref).toBeUndefined()
})
