import type { Company } from '@shared/contracts/bluebook'
import { BLUEBOOK_IDDD } from './iddd2026'
import { BLUEBOOK_2024 } from './y2024'
import { BLUEBOOK_2025 } from './y2025'

/**
 * Every entry, newest edition first. Only the API may import this, so that the site shows it to
 * signed-in students only. This repo is public, so on GitHub anyone can read it.
 */
export const COMPANIES: Company[] = [...BLUEBOOK_IDDD, ...BLUEBOOK_2025, ...BLUEBOOK_2024]
