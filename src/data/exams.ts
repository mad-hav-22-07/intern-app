import type { RoleId } from './roles'
import { HOTS_QUESTIONS } from './quantQuestions'

export type Question = {
  id: string
  text: string
  options: string[]
  answer: number
  explain: string
}

export type Exam = {
  id: string
  title: string
  role: RoleId
  minutes: number
  difficulty: 'Easy' | 'Medium' | 'Hard'
  questions: Question[]
}

const SAMPLE: Question[] = [
  {
    id: 'q1',
    text: 'A fair coin is tossed 5 times. What is the probability of getting exactly 3 heads?',
    options: ['5/16', '3/8', '5/32', '1/2'],
    answer: 0,
    explain: 'C(5,3) = 10 favourable outcomes out of 2^5 = 32, giving 10/32 = 5/16.',
  },
  {
    id: 'q2',
    text: 'What is the time complexity of building a heap from an unsorted array of n elements?',
    options: ['O(n log n)', 'O(n)', 'O(log n)', 'O(n²)'],
    answer: 1,
    explain: 'Bottom-up heapify is O(n). The O(n log n) figure is for n successive insertions, which is a different construction.',
  },
  {
    id: 'q3',
    text: 'A stock rises 25% and then falls 20%. Relative to its starting price, it is now:',
    options: ['5% higher', 'Unchanged', '5% lower', '1% lower'],
    answer: 1,
    explain: '1.25 × 0.80 = 1.00. The percentages cancel exactly in this case.',
  },
  {
    id: 'q4',
    text: 'In a relational database, which isolation level permits phantom reads?',
    options: ['Serializable', 'Repeatable Read', 'Read Committed', 'Both B and C'],
    answer: 3,
    explain: 'Only Serializable prevents phantoms. Repeatable Read prevents non-repeatable reads but, in the SQL standard, still allows phantoms.',
  },
  {
    id: 'q5',
    text: 'You have 8 identical-looking balls, one of which is heavier. Using a balance scale, what is the minimum number of weighings to guarantee finding it?',
    options: ['1', '2', '3', '4'],
    answer: 1,
    explain: 'Split 3-3-2. One weighing narrows it to a group of at most 3, a second weighing isolates the ball. Two weighings suffice.',
  },
]

export const EXAMS: Exam[] = [
  { id: 'e1', title: 'SDE Screening Simulation', role: 'sde', minutes: 60, difficulty: 'Medium', questions: SAMPLE },
  { id: 'e2', title: 'Quant Mental Maths Sprint', role: 'quant', minutes: 8, difficulty: 'Hard', questions: SAMPLE },
  { id: 'e3', title: 'Probability Fundamentals', role: 'quant', minutes: 45, difficulty: 'Medium', questions: SAMPLE },
  { id: 'e4', title: 'Consulting Guesstimate Drill', role: 'consult', minutes: 30, difficulty: 'Medium', questions: SAMPLE },
  { id: 'e5', title: 'Finance Aptitude: Full Length', role: 'finance', minutes: 60, difficulty: 'Medium', questions: SAMPLE },
  { id: 'e6', title: 'ML Fundamentals Quiz', role: 'aiml', minutes: 40, difficulty: 'Hard', questions: SAMPLE },
  { id: 'e7', title: 'FMCG Aptitude + Verbal', role: 'fmcg', minutes: 50, difficulty: 'Easy', questions: SAMPLE },
  { id: 'e8', title: 'Core Fundamentals: Mechanical', role: 'core', minutes: 45, difficulty: 'Medium', questions: SAMPLE },
  /*
   * The first paper made of questions we actually wrote rather than placeholder
   * samples. Short on purpose: two questions modelled on Heard on the Street's
   * first chapter, both chosen because the *reasoning* is the point and the
   * arithmetic is nothing.
   */
  {
    id: 'e-hots-1',
    title: 'Heard on the Street: Chapter 1 Warm-up',
    role: 'quant',
    minutes: 10,
    difficulty: 'Medium',
    questions: HOTS_QUESTIONS,
  },
]
