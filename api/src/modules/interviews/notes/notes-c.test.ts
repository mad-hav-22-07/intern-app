import { expect, test } from 'vitest'
import { ROUNDS } from '@/data/interviews'
import { PROJECT_QUESTIONS } from '@/data/projectQuestions'
import { NOTES as AIML } from './aiml'
import { NOTES as CORE } from './core'
import { PROJECT_NOTES } from './projects'
import type { QuestionNotes } from './types'

function expectUsable(name: string, notes: QuestionNotes, followUp?: string) {
  const texts = [notes.answer, ...notes.strong, ...notes.mistakes, ...notes.pushOn, notes.hint]
  for (const list of [notes.strong, notes.mistakes, notes.pushOn]) expect(list.length, name).toBeGreaterThan(0)
  expect(texts.every((text) => text.trim()), name).toBe(true)
  expect(texts.join(' ').split(/\s+/).length, name).toBeLessThan(250)
  if (followUp) expect(notes.pushOn[0], name).toBe(followUp)
}

test.each([['aiml', AIML], ['core', CORE]] as const)('every question of every %s round has notes', (role, notes) => {
  expect(Object.keys(notes)).toEqual(ROUNDS[role].map(({ id }) => id))
  for (const { id, script } of ROUNDS[role]) {
    expect(notes[id].length, id).toBe(script.length)
    script.forEach(({ followUp }, i) => expectUsable(`${id} ${i + 1}`, notes[id][i], followUp))
  }
})

test('notes on project questions belong to a question we ask', () => {
  const questions = Object.values(PROJECT_QUESTIONS).flat()
  for (const [q, notes] of Object.entries(PROJECT_NOTES)) {
    const question = questions.find((each) => each.q === q)
    expect(question, q).toBeDefined()
    expectUsable(q, notes, question!.followUp)
  }
})
