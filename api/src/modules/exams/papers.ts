import { createHash } from 'node:crypto'
import type { ExamPaper } from '@shared/contracts/exams'
import { bank, LEVELS, type Level, type Question, type Section } from './bank'
import { mentalMaths } from './mentalMaths'
import { randomFrom, type Random } from './random'

export type Paper = Omit<ExamPaper, 'questionCount'> & { parts: [Section | 'mental maths', count: number][] }
type Drawn = Pick<Question, 'text' | 'code' | 'options' | 'answer' | 'explain'>

export const PAPERS: Paper[] = [
  { id: 'e1', title: 'CS fundamentals', role: 'sde', minutes: 30, difficulty: 'Medium', parts: [['cs', 20]] },
  { id: 'e2', title: 'Mental maths, 80 in 8', role: 'quant', minutes: 8, difficulty: 'Hard', parts: [['mental maths', 80]] },
  { id: 'e3', title: 'Probability', role: 'quant', minutes: 30, difficulty: 'Medium', parts: [['probability', 15]] },
  { id: 'e4', title: 'Guesstimates', role: 'consult', minutes: 20, difficulty: 'Medium', parts: [['consulting', 8]] },
  { id: 'e5', title: 'Finance and aptitude', role: 'finance', minutes: 35, difficulty: 'Medium', parts: [['finance', 10], ['aptitude', 10], ['reasoning', 5]] },
  { id: 'e6', title: 'ML fundamentals', role: 'aiml', minutes: 30, difficulty: 'Hard', parts: [['ml', 20]] },
  { id: 'e7', title: 'Aptitude and verbal', role: 'fmcg', minutes: 35, difficulty: 'Easy', parts: [['aptitude', 12], ['reasoning', 8], ['verbal', 10]] },
  { id: 'e8', title: 'Mechanical fundamentals', role: 'core', minutes: 35, difficulty: 'Medium', parts: [['mechanical', 20]] },
]

/** The papers with enough questions behind them. The rest stay hidden rather than repeat one. */
export const availablePapers = PAPERS.filter((p) =>
  p.parts.every(([section, count]) => section === 'mental maths' || bank[section].length >= count),
)

const MIX: Record<Paper['difficulty'], Record<Level, number>> = {
  Easy: { easy: 0.5, medium: 0.4, hard: 0.1 },
  Medium: { easy: 0.3, medium: 0.5, hard: 0.2 },
  Hard: { easy: 0.2, medium: 0.4, hard: 0.4 },
}

/** Easiest first. A level that runs short is made up from the others. */
function pickQuestions(pool: Question[], count: number, mix: Record<Level, number>, random: Random) {
  const shuffled = random.shuffle(pool)
  const picked = new Set(
    LEVELS.flatMap((level) =>
      shuffled.filter((q) => q.difficulty === level).slice(0, Math.floor(count * mix[level])),
    ),
  )
  for (const q of shuffled) {
    if (picked.size === count) break
    picked.add(q)
  }
  return [...picked].sort((a, b) => LEVELS.indexOf(a.difficulty) - LEVELS.indexOf(b.difficulty))
}

/** The same key always gives the same questions, with their options in the same order. */
export function drawPaper(paper: Paper, key: string): Drawn[] {
  const random = randomFrom(key)
  return paper.parts
    .flatMap(([section, count]): Drawn[] =>
      section === 'mental maths'
        ? mentalMaths(random, count)
        : pickQuestions(bank[section], count, MIX[paper.difficulty], random),
    )
    .map((q) => {
      const order = random.shuffle([0, 1, 2, 3])
      return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) }
    })
}

/** Solo and challenge keys start differently, so no solo seed can bring up a challenge's paper. */
export const draw = (paper: Paper, seed: string, inChallenge: boolean) =>
  drawPaper(paper, `${inChallenge ? 'challenge' : 'solo'}:${paper.id}:${seed}`)

/** Changes if a question behind the paper does, or the way they are picked. */
export const fingerprint = (paper: Paper) =>
  createHash('sha256')
    .update(JSON.stringify([
      paper.parts.map(([section]) => section === 'mental maths' ? section : bank[section]),
      drawPaper(paper, 'fingerprint'),
    ]))
    .digest('hex')
    .slice(0, 16)
