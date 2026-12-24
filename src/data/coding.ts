import { ALL_PROBLEMS } from './problems'
import type { CodingProblem } from './problemTypes'
import type { RoleId } from './roles'
import type { BankDifficulty } from './questionBank'

export * from './problemTypes'

export const CODING_PROBLEMS: CodingProblem[] = ALL_PROBLEMS

export const PROBLEM_MAP: Record<string, CodingProblem> = Object.fromEntries(
  CODING_PROBLEMS.map((p) => [p.id, p]),
)

export type CodingRound = {
  /** Challenges and saved work refer to it, so it never changes. */
  id: string
  title: string
  role: RoleId
  minutes: number
  difficulty: BankDifficulty
  problemIds: string[]
  /** Blocks paste in the editor and counts every try in the report. */
  blockPaste: boolean
}

export const CODING_ROUNDS: CodingRound[] = [
  {
    id: 'cr1',
    title: 'Hash maps, windows and intervals',
    role: 'sde',
    minutes: 75,
    difficulty: 'Medium',
    problemIds: ['cp-pair-sum', 'cp-distinct-window', 'cp-room-booking'],
    blockPaste: true,
  },
  {
    id: 'cr2',
    title: 'One array problem',
    role: 'sde',
    minutes: 20,
    difficulty: 'Easy',
    problemIds: ['cp-pair-sum'],
    blockPaste: false,
  },
  {
    id: 'cr3',
    title: 'Arrays and hashing',
    role: 'sde',
    minutes: 45,
    difficulty: 'Medium',
    problemIds: ['cp-ar-class-president', 'cp-ar-badge-chain', 'cp-ar-donation-batches'],
    blockPaste: true,
  },
  {
    id: 'cr4',
    title: 'Two pointers',
    role: 'sde',
    minutes: 50,
    difficulty: 'Medium',
    problemIds: ['cp-tp-mirror-message', 'cp-tp-canal-dam', 'cp-tp-rain-basin'],
    blockPaste: true,
  },
  {
    id: 'cr5',
    title: 'Binary search and stacks',
    role: 'sde',
    minutes: 60,
    difficulty: 'Medium',
    problemIds: ['cp-se-first-fit-bin', 'cp-se-conveyor-load', 'cp-se-widest-shelf-span'],
    blockPaste: true,
  },
  {
    id: 'cr6',
    title: 'Dynamic programming',
    role: 'sde',
    minutes: 60,
    difficulty: 'Hard',
    problemIds: ['cp-dp-vault-row', 'cp-dp-canteen-change', 'cp-dp-roll-correction'],
    blockPaste: true,
  },
  {
    id: 'cr7',
    title: 'Graphs, grids and bits',
    role: 'sde',
    minutes: 60,
    difficulty: 'Hard',
    problemIds: ['cp-gr-land-blocks', 'cp-gr-semester-plan', 'cp-gr-twin-loners'],
    blockPaste: true,
  },
  {
    id: 'cr8',
    title: 'Arrays, greedy and heaps',
    role: 'quant',
    minutes: 45,
    difficulty: 'Medium',
    problemIds: ['cp-ar-scoreboard-echo', 'cp-dp-shuttle-loop', 'cp-se-kth-topper'],
    blockPaste: true,
  },
]
