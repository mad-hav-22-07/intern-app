import { createHash, randomUUID } from 'node:crypto'
import type { Challenge } from '@shared/contracts/friends'
import type { ExamPaper, ExamResult, ExamSubmission, StartedExam } from '@shared/contracts/exams'
import type { Db } from '../../db/client'
import { badRequest, conflict, notFound } from '../../errors'
import { checkOpen, getChallenge, submitResult } from '../friends/service'
import { availablePapers, drawPaper } from './papers'

type Paper = (typeof availablePapers)[number]
type Drawn = ReturnType<typeof drawPaper>

export function listPapers(): ExamPaper[] {
  return availablePapers.map(({ parts, ...paper }) => ({
    ...paper,
    questionCount: parts.reduce((sum, [, count]) => sum + count, 0),
  }))
}

function getPaper(id: string): Paper {
  const paper = availablePapers.find((p) => p.id === id)
  if (!paper) throw notFound('Paper')
  return paper
}

async function getChallengeFor(db: Db, me: string, paper: Paper, id: string): Promise<Challenge> {
  const found = await getChallenge(db, me, id)
  if (found.examId !== paper.id) throw badRequest('This challenge is for a different paper.')
  return found
}

/** Solo and challenge keys start differently, so no solo seed can bring up a challenge's paper. */
const draw = (paper: Paper, seed: string, challengeId?: string) =>
  drawPaper(paper, challengeId ? `challenge:${paper.id}:${challengeId}` : `solo:${paper.id}:${seed}`)

/** Covers only what the student was shown. With the answers in it, it could be used to guess them. */
const versionOf = (questions: Drawn) =>
  createHash('sha256')
    .update(JSON.stringify(questions.map((q) => [q.text, q.code, q.options])))
    .digest('hex')
    .slice(0, 16)

export async function startExam(db: Db, me: string, paperId: string, challengeId?: string): Promise<StartedExam> {
  const paper = getPaper(paperId)
  if (challengeId) {
    const found = await getChallengeFor(db, me, paper, challengeId)
    if (found.mine) throw conflict("You've already taken this paper.")
    checkOpen(found)
  }
  const seed = challengeId ?? randomUUID()
  const questions = draw(paper, seed, challengeId)
  return {
    seed,
    version: versionOf(questions),
    questions: questions.map(({ text, code, options }) => ({ text, code, options })),
  }
}

export async function submitExam(
  db: Db,
  me: string,
  paperId: string,
  { seed, version, answers, durationSecs, challengeId }: ExamSubmission,
): Promise<ExamResult> {
  const paper = getPaper(paperId)
  const found = challengeId ? await getChallengeFor(db, me, paper, challengeId) : null
  if (found && !found.mine) checkOpen(found)

  const questions = draw(paper, seed, challengeId)
  if (versionOf(questions) !== version) {
    throw conflict("This paper's questions changed while you were taking it, so it can't be marked. Start it again.")
  }
  if (answers.length !== questions.length) throw badRequest('Send one answer for each question.')
  if (durationSecs > paper.minutes * 60) throw badRequest(`This paper has a ${paper.minutes} minute limit.`)

  const score = questions.filter((q, i) => q.answer === answers[i]).length
  const result = { score, total: questions.length, durationSecs }
  return {
    ...result,
    challenge: found && (await submitResult(db, me, found, result)),
    review: questions.map((q, i) => ({ ...q, picked: answers[i] })),
  }
}
