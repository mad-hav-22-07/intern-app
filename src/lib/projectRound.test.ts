import { expect, test } from 'vitest'
import { PROJECT_QUESTIONS, type ProjectGroup, type ProjectQuestion } from '@/data/projectQuestions'
import { ROLES } from '@/data/roles'
import { drawProjectRound, slotsFor, swapQuestion } from './projectRound'

const groupOf = (q: ProjectQuestion) =>
  (Object.keys(PROJECT_QUESTIONS) as ProjectGroup[]).find((g) => PROJECT_QUESTIONS[g].includes(q))!
const roles = ROLES.map((r) => r.id)
/** What someone going for this role could have built. */
const SUITS: Record<string, ProjectGroup[]> = {
  sde: ['any', 'software', 'people'],
  quant: ['any', 'data', 'software', 'research', 'people'],
  consult: ['any', 'data', 'people'],
  finance: ['any', 'data', 'people'],
  aiml: ['any', 'ml', 'data', 'research', 'people'],
  fmcg: ['any', 'data', 'people'],
  core: ['any', 'hardware', 'research', 'people'],
}

test('every role gets five different questions, only from groups that suit it, and one on people', () => {
  for (const role of roles) {
    for (let n = 0; n < 50; n++) {
      const { script } = drawProjectRound(role, [])
      expect(new Set(script).size).toBe(5)
      expect(script.map(groupOf).filter((g) => !SUITS[role].includes(g))).toEqual([])
      expect(script.map(groupOf).filter((g) => g === 'people')).toHaveLength(1)
    }
  }
})

test('the second and third rounds repeat nothing from the ones before, and it never runs out', () => {
  for (const role of roles) {
    const asked: ProjectQuestion[] = []
    for (let n = 0; n < 3; n++) {
      const { script } = drawProjectRound(role, asked)
      expect(script.filter((q) => asked.includes(q))).toEqual([])
      asked.push(...script)
    }
    for (let n = 0; n < 20; n++) {
      const { script } = drawProjectRound(role, asked)
      expect(new Set(script).size).toBe(5)
      asked.push(...script)
    }
  }
})

test('swapping changes one question for another that suits the role', () => {
  const round = drawProjectRound('core', [])
  for (const at of round.script.keys()) {
    const { script } = swapQuestion(round, 'core', at, round.script)
    expect(script.filter((q, i) => q !== round.script[i])).toEqual([script[at]])
    expect(round.script).not.toContain(script[at])
    expect(slotsFor('core')[at]).toContain(groupOf(script[at]))
  }
})
