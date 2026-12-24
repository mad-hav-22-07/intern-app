import { COMPANIES_A_L } from './a-l'
import { GENERAL } from './general'
import { COMPANIES_M_Z } from './m-z'
import type { WriteUp } from './types'

export { FINDINGS } from './findings'
export type { Finding, WriteUp, WriteUpKind } from './types'

/** Newest first, and the undated ones last. Load this through `useWriteUps`, because it is large. */
export const WRITE_UPS: WriteUp[] = [...COMPANIES_A_L, ...COMPANIES_M_Z, ...GENERAL].sort((a, b) =>
  (b.date ?? '').localeCompare(a.date ?? ''),
)
