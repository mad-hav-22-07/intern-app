import { expect, test } from 'vitest'
import { ROUNDS } from '@/data/interviews'
import { PROJECT_QUESTIONS } from '@/data/projectQuestions'
import { notesFor, ROUND_NOTES } from '.'
import { PROJECT_NOTES } from './projects'
import type { QuestionNotes } from './types'

const rounds = Object.values(ROUNDS).flat()
const projectQuestions = Object.values(PROJECT_QUESTIONS).flat()
/** Words that only make sense to the interviewer. The student reads `answer` in the review. */
const ORDER = /\b(never|don[’']t|do not) (ask|call|claim|say|quote|argue|confirm|count|supply)\b|\bjudge (only|the|their)\b|\b(if asked|ask (them|for|where|which|what|how))\b/i

function expectWhole({ answer, judge = '-', strong, mistakes, pushOn, hint }: QuestionNotes, followUp?: string) {
  for (const list of [strong, mistakes, pushOn]) expect(list.length).toBeGreaterThan(0)
  const texts = [answer, judge, ...strong, ...mistakes, ...pushOn, hint]
  for (const text of texts) expect(text.trim()).not.toBe('')
  // More than this is too much for a small model.
  expect(texts.join(' ').split(/\s+/).length).toBeLessThan(260)
  if (followUp) expect(pushOn[0]).toBe(followUp)
}

test('the notes are on the rounds that we have, and on no others', () => {
  expect(Object.keys(ROUND_NOTES).sort()).toEqual(rounds.map(({ id }) => id).sort())
})

test.each(rounds)('$id has notes on every question', ({ id, script }) => {
  expect(ROUND_NOTES[id]).toHaveLength(script.length)
  script.forEach(({ followUp }, i) => expectWhole(ROUND_NOTES[id][i], followUp))
})

test.each(Object.entries(PROJECT_NOTES))('the notes on “%s” belong to a question that we ask', (q, notes) => {
  const question = projectQuestions.find((each) => each.q === q)
  expect(question).toBeDefined()
  expectWhole(notes, question!.followUp)
})

test('the interviewer knows what every project question is after, and what to push on', () => {
  projectQuestions.forEach((question, i) => {
    const { answer, pushOn } = notesFor('projects', i, question)
    expect(answer.trim(), question.q).not.toBe('')
    expect(pushOn.length, question.q).toBeGreaterThan(0)
  })
})

test('no answer that the student will read has an order to the interviewer in it', () => {
  const answers = [...Object.values(ROUND_NOTES).flat(), ...projectQuestions.map((question, i) => notesFor('projects', i, question))].map(({ answer }) => answer)
  expect(answers.filter((answer) => ORDER.test(answer))).toEqual([])
})
