import type { CodingProblem } from '../problemTypes'
import { CORE_PROBLEMS } from './core'
import { ARRAYS_PROBLEMS } from './arrays-hashing'
import { TWO_POINTER_PROBLEMS } from './two-pointers'
import { SEARCH_PROBLEMS } from './search-stack'
import { DP_PROBLEMS } from './dp-greedy'
import { GRAPH_PROBLEMS } from './graphs-bits'

/** In the order the practice list shows them. `docs/AUTHORING-PROBLEMS.md` says how to add one. */
export const ALL_PROBLEMS: CodingProblem[] = [
  ...CORE_PROBLEMS,
  ...ARRAYS_PROBLEMS,
  ...TWO_POINTER_PROBLEMS,
  ...SEARCH_PROBLEMS,
  ...DP_PROBLEMS,
  ...GRAPH_PROBLEMS,
]
