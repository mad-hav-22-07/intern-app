import { describe, expect, test } from 'vitest'
import { ROUNDS } from '@/data/interviews'
import { NOTES as consult } from './consult'
import { NOTES as finance } from './finance'
import { NOTES as fmcg } from './fmcg'

describe.each([
  ['consult', consult],
  ['finance', finance],
  ['fmcg', fmcg],
] as const)('notes for %s', (role, notes) => {
  test('cover these rounds and no others', () => {
    expect(Object.keys(notes)).toEqual(ROUNDS[role].map((round) => round.id))
  })

  test.each(ROUNDS[role])('$id has notes for every question, short enough for a small model', ({ id, script }) => {
    expect(notes[id]).toHaveLength(script.length)
    script.forEach(({ followUp }, i) => {
      const { answer, strong, mistakes, pushOn, hint } = notes[id][i]
      if (followUp) expect(pushOn[0]).toBe(followUp)
      for (const list of [strong, mistakes, pushOn]) expect(list.length).toBeGreaterThan(1)
      const lines = [answer, ...strong, ...mistakes, ...pushOn, hint]
      expect(lines.every((line) => line.trim())).toBe(true)
      expect(lines.join(' ').split(/\s+/).length).toBeLessThan(250)
    })
  })
})
