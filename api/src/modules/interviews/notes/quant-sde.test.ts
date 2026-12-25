import { describe, expect, test } from 'vitest'
import { ROUNDS } from '@/data/interviews'
import { NOTES as quant } from './quant'
import { NOTES as sde } from './sde'

describe.each(Object.entries({ quant, sde }))('the interviewer’s notes for %s', (role, notes) => {
  const rounds = ROUNDS[role as 'quant' | 'sde']

  test('cover the rounds we have and no others', () => {
    expect(Object.keys(notes)).toEqual(rounds.map((r) => r.id))
  })

  test.each(rounds)('$id has notes for every question, short enough for a small model', ({ id, script }) => {
    expect(notes[id]).toHaveLength(script.length)
    script.forEach(({ q, followUp }, i) => {
      const { answer, strong, mistakes, pushOn, hint } = notes[id][i]
      const texts = [answer, hint, ...strong, ...mistakes, ...pushOn]
      for (const list of [strong, mistakes, pushOn]) expect(list.length, q).toBeGreaterThan(0)
      for (const text of texts) expect(text.trim(), q).not.toBe('')
      if (followUp) expect(pushOn[0]).toBe(followUp)
      expect(texts.join(' ').split(/\s+/).length, q).toBeLessThan(250)
    })
  })
})
