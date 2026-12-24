import { createHash, randomUUID } from 'node:crypto'
import type { Challenge } from '@shared/contracts/friends'
import type { ExamPaper, ExamResult, ExamSubmission, StartedExam } from '@shared/contracts/exams'
import type { Db } from '../../db/client'
import { badRequest, conflict, notFound } from '../../errors'
import { saveAttempt } from '../attempts/service'
import { checkNotChallenge, checkOpen, getChallenge, getChallengeToFinish, submitResult } from '../friends/service'
import { availablePapers, draw, type Paper } from './papers'

type Drawn = ReturnType<typeof draw>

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

function checkPaper(found: Challenge, paper: Paper) {
  if (found.examId !== paper.id) throw badRequest('This challenge is for a different paper.')
}

/** Covers only what the student was shown. With the answers in it, it could be used to guess them. */
const versionOf = (questions: Drawn) =>
  createHash('sha256')
    .update(JSON.stringify(questions.map((q) => [q.text, q.code, q.options])))
    .digest('hex')
    .slice(0, 16)

export async function startExam(db: Db, me: string, paperId: string, challengeId?: string): Promise<StartedExam> {
  const paper = getPaper(paperId)
  if (challengeId) {
    const found = await getChallenge(db, me, challengeId)
    checkPaper(found, paper)
    if (found.mine) throw conflict('You’ve already taken this paper.')
    checkOpen(found)
  }
  const seed = challengeId ?? randomUUID()
  const questions = draw(paper, seed, Boolean(challengeId))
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
  if (!challengeId) await checkNotChallenge(db, me, seed)
  const found = challengeId ? await getChallengeToFinish(db, me, challengeId) : null
  if (found) {
    checkPaper(found, paper)
    if (!found.mine) checkOpen(found)
  }

  // In a challenge its id decides the questions, whatever seed was sent.
  const id = challengeId ?? seed
  const questions = draw(paper, id, Boolean(challengeId))
  if (versionOf(questions) !== version) {
    throw conflict('This paper’s questions changed while you were taking it, so it can’t be marked. Start it again.')
  }
  if (answers.length !== questions.length) throw badRequest('Send one answer for each question.')
  if (durationSecs > paper.minutes * 60) throw badRequest(`This paper has a ${paper.minutes} minute limit.`)

  const score = questions.filter((q, i) => q.answer === answers[i]).length
  const result = { score, total: questions.length, durationSecs }
  const review = questions.map(({ text, code, options, answer, explain }, i) => ({
    text,
    code,
    options,
    picked: answers[i],
    answer,
    explain,
  }))
  const challenge = await db.transaction(async (tx) => {
    const standing = found && (await submitResult(tx, me, found, result))
    const { title, role, minutes } = paper
    await saveAttempt(tx, me, { id, kind: 'mcq', paperId, title, role, minutes, ...result, items: review })
    return standing
  })
  return { ...result, challenge, review }
}
