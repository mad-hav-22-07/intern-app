import type { BankDifficulty } from '../questionBank'

export type CaseKind = 'Guesstimate' | 'Business' | 'Product'

export type PracticeCase = {
  id: string
  title: string
  kind: CaseKind
  difficulty: BankDifficulty
  /** How long an interviewer would give it. */
  minutes: number
}

/** The first cell of each row is its label. */
export type CaseTable = { head?: string[]; rows: string[][] }

export type CaseText = {
  prompt: string
  tables?: CaseTable[]
  followUps: { question: string; answer: string }[]
  solution: string[]
  mistakes: string[]
}

/** Ids are what students' ticks and saved answers refer to, so they never change. */
export const CASES: PracticeCase[] = [
  { id: 'pc-chai-on-campus', title: 'Tea and coffee on campus', kind: 'Guesstimate', difficulty: 'Easy', minutes: 10 },
  { id: 'pc-auto-trips-chennai', title: 'Auto-rickshaw trips in Chennai', kind: 'Guesstimate', difficulty: 'Easy', minutes: 12 },
  { id: 'pc-washing-machines-a-year', title: 'Washing machines sold in a year', kind: 'Guesstimate', difficulty: 'Medium', minutes: 15 },
  { id: 'pc-metro-exit-gates', title: 'Exit gates at a metro station', kind: 'Guesstimate', difficulty: 'Medium', minutes: 15 },
  { id: 'pc-water-tankers', title: 'Water tankers in a dry summer', kind: 'Guesstimate', difficulty: 'Hard', minutes: 20 },
  { id: 'pc-wedding-cards', title: 'Wedding cards in Tamil Nadu', kind: 'Guesstimate', difficulty: 'Medium', minutes: 15 },
  { id: 'pc-highway-food-court', title: 'A day at a highway food court', kind: 'Guesstimate', difficulty: 'Medium', minutes: 15 },
  { id: 'pc-hostel-internet', title: 'Internet for a hostel at 10 pm', kind: 'Guesstimate', difficulty: 'Medium', minutes: 15 },
  { id: 'pc-more-orders-less-profit', title: 'More orders, less profit', kind: 'Business', difficulty: 'Medium', minutes: 25 },
  { id: 'pc-loss-making-centre', title: 'Close the loss-making centre?', kind: 'Business', difficulty: 'Easy', minutes: 20 },
  { id: 'pc-mill-new-loom', title: 'The mill that wants another loom', kind: 'Business', difficulty: 'Medium', minutes: 25 },
  { id: 'pc-half-litre-milk', title: 'Half a litre at every door', kind: 'Business', difficulty: 'Hard', minutes: 30 },
  { id: 'pc-purifier-growth', title: 'From 100 crore to 150 crore', kind: 'Business', difficulty: 'Medium', minutes: 25 },
  { id: 'pc-biggest-customer-discount', title: 'The biggest customer wants 8% off', kind: 'Business', difficulty: 'Hard', minutes: 30 },
  { id: 'pc-lunch-boxes-new-city', title: 'Lunch boxes in a new city', kind: 'Business', difficulty: 'Medium', minutes: 25 },
  { id: 'pc-small-town-pharmacies', title: 'Pharmacies in small towns', kind: 'Business', difficulty: 'Hard', minutes: 35 },
  { id: 'pc-tyre-sensor-price', title: 'What is a tyre sensor worth?', kind: 'Business', difficulty: 'Medium', minutes: 25 },
  { id: 'pc-campus-cycles-pricing', title: 'Cycles on campus: per ride or a pass?', kind: 'Business', difficulty: 'Easy', minutes: 20 },
  { id: 'pc-orders-fell', title: 'Orders fell 12% in a week', kind: 'Product', difficulty: 'Medium', minutes: 25 },
  { id: 'pc-time-spent-fell', title: 'Time spent dropped after a campaign', kind: 'Product', difficulty: 'Hard', minutes: 25 },
  { id: 'pc-study-reminders', title: 'Do reminders help people study?', kind: 'Product', difficulty: 'Hard', minutes: 30 },
  { id: 'pc-hospital-waiting', title: 'Waiting at a government hospital', kind: 'Product', difficulty: 'Medium', minutes: 30 },
  { id: 'pc-signed-up-never-saved', title: 'Signed up, never saved', kind: 'Product', difficulty: 'Medium', minutes: 25 },
  { id: 'pc-hostel-laundry', title: 'Sunday at the hostel laundry', kind: 'Product', difficulty: 'Easy', minutes: 20 },
]

const FILES: Record<CaseKind, () => Promise<{ TEXTS: Record<string, CaseText> }>> = {
  Guesstimate: () => import('./guesstimates'),
  Business: () => import('./business'),
  Product: () => import('./product'),
}
const loaded: Partial<Record<CaseKind, Promise<Record<string, CaseText>>>> = {}

/** The texts of one kind, by id. Always the same promise, so React's `use` can wait for it. */
export const caseTexts = (kind: CaseKind) => (loaded[kind] ??= FILES[kind]().then((file) => file.TEXTS))
