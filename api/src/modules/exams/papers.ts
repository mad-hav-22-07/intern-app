import type { ExamPaper } from '@shared/contracts/exams'
import { bank, LEVELS, type Level, type Question, type Section } from './bank'
import { mentalMaths } from './mentalMaths'
import { randomFrom, type Random } from './random'

type Paper = Omit<ExamPaper, 'questionCount'> & { parts: [Section | 'mental maths', count: number][] }
type Drawn = Pick<Question, 'text' | 'code' | 'options' | 'answer' | 'explain'>

export const PAPERS: Paper[] = [
  { id: 'e1', title: 'SDE Screening Simulation', role: 'sde', minutes: 30, difficulty: 'Medium', parts: [['cs', 20]] },
  { id: 'e2', title: 'Quant Mental Maths Sprint', role: 'quant', minutes: 8, difficulty: 'Hard', parts: [['mental maths', 80]] },
  { id: 'e3', title: 'Probability Fundamentals', role: 'quant', minutes: 30, difficulty: 'Medium', parts: [['probability', 15]] },
  { id: 'e4', title: 'Consulting Guesstimate Drill', role: 'consult', minutes: 20, difficulty: 'Medium', parts: [['consulting', 8]] },
  { id: 'e5', title: 'Finance Aptitude', role: 'finance', minutes: 35, difficulty: 'Medium', parts: [['finance', 10], ['aptitude', 10], ['reasoning', 5]] },
  { id: 'e6', title: 'ML Fundamentals Quiz', role: 'aiml', minutes: 30, difficulty: 'Hard', parts: [['ml', 20]] },
  { id: 'e7', title: 'FMCG Aptitude and Verbal', role: 'fmcg', minutes: 35, difficulty: 'Easy', parts: [['aptitude', 12], ['reasoning', 8], ['verbal', 10]] },
  { id: 'e8', title: 'Core Fundamentals: Mechanical', role: 'core', minutes: 35, difficulty: 'Medium', parts: [['mechanical', 20]] },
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
