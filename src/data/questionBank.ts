import { CODING } from './bankCoding'
import { CONSULT } from './bankConsult'
import { CORE } from './bankCore'
import { FINANCE } from './bankFinance'
import { ML } from './bankMl'
import { QUANT } from './bankQuant'
import type { RoleId } from './roles'

// We keep a title, a topic and a link, never the question itself. Ids are what students' ticks refer to, so
// they never change. `npm run check:links` checks every link.

export type BankSource =
  | 'AtCoder'
  | 'Bain & Company'
  | 'Brainstellar'
  | 'Bridgespan'
  | 'Capital One'
  | 'CFA Institute'
  | 'Chip Huyen'
  | 'Codeforces'
  | 'CS:APP'
  | 'CSES'
  | 'Cut the Knot'
  | 'Data Science Analytical Handbook'
  | 'Deep-ML'
  | 'Deloitte'
  | 'ETH Zurich'
  | 'GATE'
  | 'GeeksforGeeks'
  | 'HackerRank'
  | 'HDLBits'
  | 'Hello Interview'
  | 'HMMT'
  | 'IndiaBIX'
  | 'Institute of Actuaries of India'
  | 'Jane Street'
  | 'Kaggle'
  | 'Kearney'
  | 'Kurose and Ross'
  | 'Lazaridis School'
  | 'Learn C++'
  | 'LeetCode'
  | 'McKinsey'
  | 'Mergers & Inquisitions'
  | 'Milgard School'
  | 'MIT OCW'
  | 'MIT Sloan'
  | 'NeetCode'
  | 'NHH'
  | 'NPTEL'
  | 'NYU Stern'
  | 'PrepLounge'
  | 'Project Euler'
  | 'PuzzledQuant'
  | 'QuantGuide'
  | 'Simon-Kucher'
  | 'Society of Actuaries'
  | 'The Product Folks'
  | 'Three Easy Pieces'
  | 'UC Berkeley'
  | 'University of Cologne'
  | 'Use The Index, Luke'
  | 'Wall Street Prep'
  | 'XLRI consulting club'

export type BankDifficulty = 'Easy' | 'Medium' | 'Hard'

export type BankItem = {
  id: string
  title: string
  source: BankSource
  url: string
  difficulty: BankDifficulty
  topics: string[]
  roles: RoleId[]
  note?: string
}

export const QUESTION_BANK: BankItem[] = [...QUANT, ...ML, ...CONSULT, ...FINANCE, ...CORE, ...CODING]

export const BANK_SOURCES = [...new Set(QUESTION_BANK.map((q) => q.source))].sort()
