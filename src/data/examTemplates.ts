import type { CodingRound } from './coding'
import type { BankDifficulty } from './questionBank'
import type { RoleId } from './roles'

type ExamTemplate = {
  /** Challenges and saved work refer to it, so it never changes. */
  id: string
  title: string
  role: RoleId
  tier: BankDifficulty
  minutes: number
  problemIds: string[]
  blockPaste: boolean
}

export const EXAM_TEMPLATES: ExamTemplate[] = [
  {
    id: 'tpl-sde-screener',
    title: 'One string problem',
    role: 'sde',
    tier: 'Easy',
    minutes: 30,
    problemIds: ['cp-tp-mirror-message'],
    blockPaste: false,
  },
  {
    id: 'tpl-sde-easy',
    title: 'Hash maps and grids',
    role: 'sde',
    tier: 'Easy',
    minutes: 45,
    problemIds: ['cp-pair-sum', 'cp-gr-land-blocks'],
    blockPaste: false,
  },
  {
    id: 'tpl-sde-medium',
    title: 'Two pointers, heaps and graphs',
    role: 'sde',
    tier: 'Medium',
    minutes: 90,
    problemIds: ['cp-tp-canal-dam', 'cp-se-kth-topper', 'cp-gr-redundant-cable'],
    blockPaste: true,
  },
  {
    id: 'tpl-sde-hard',
    title: 'Two hard array problems',
    role: 'sde',
    tier: 'Hard',
    minutes: 90,
    problemIds: ['cp-tp-rain-basin', 'cp-se-widest-shelf-span'],
    blockPaste: true,
  },
  {
    id: 'tpl-sde-final',
    title: 'DP, bits and prefix sums',
    role: 'sde',
    tier: 'Hard',
    minutes: 120,
    problemIds: ['cp-dp-roll-correction', 'cp-gr-twin-loners', 'cp-ar-donation-batches'],
    blockPaste: true,
  },
  {
    id: 'tpl-quant-easy',
    title: 'DP and binary search',
    role: 'quant',
    tier: 'Easy',
    minutes: 40,
    problemIds: ['cp-dp-vault-row', 'cp-se-first-fit-bin'],
    blockPaste: false,
  },
  {
    id: 'tpl-quant-medium',
    title: 'Prefix products, DP and binary search',
    role: 'quant',
    tier: 'Medium',
    minutes: 90,
    problemIds: ['cp-ar-scoreboard-echo', 'cp-dp-momentum-streak', 'cp-se-conveyor-load'],
    blockPaste: true,
  },
  {
    id: 'tpl-quant-hard',
    title: 'Hard prefix sums and DP',
    role: 'quant',
    tier: 'Hard',
    minutes: 90,
    problemIds: ['cp-ar-donation-batches', 'cp-dp-roll-correction'],
    blockPaste: true,
  },
]

export function toRound({ tier, ...round }: ExamTemplate): CodingRound {
  return { ...round, difficulty: tier }
}

/**
 * Papers another role shares, because its tests ask the same things in the Blue Book. Mock exams lists them last.
 * The ones starting with `e` are in `api/src/modules/exams/papers.ts`.
 */
export const BORROWED_PAPERS: Partial<Record<RoleId, string[]>> = {
  sde: ['e7'],
  consult: ['e7'],
  finance: ['e3', 'e4'],
  aiml: ['e3', 'tpl-sde-easy', 'tpl-sde-medium'],
  fmcg: ['e4'],
  core: ['e7'],
}
