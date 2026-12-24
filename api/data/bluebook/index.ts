import type { Company } from '@shared/contracts/bluebook'
import { BLUEBOOK_IDDD } from './iddd2026'
import { BLUEBOOK_2024 } from './y2024'
import { BLUEBOOK_2025 } from './y2025'

/**
 * Every entry, newest edition first. The books are IIT Madras property and stay inside the
 * institute, so only the API may import this. Nothing in `src/` should.
 */
export const COMPANIES: Company[] = [...BLUEBOOK_IDDD, ...BLUEBOOK_2025, ...BLUEBOOK_2024]
