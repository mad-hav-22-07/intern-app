import type { ItemDifficulty } from '@/data/quant'
import { cn } from '@/lib/cn'

/** Darker means harder. Every row has one, so it stays a plain word. */
const TONE: Record<ItemDifficulty, string> = {
  Easy: 'text-muted',
  Medium: 'text-ink',
  Hard: 'font-semibold text-ink',
  Deadly: 'font-semibold text-ink',
}

export function Difficulty({ level }: { level: ItemDifficulty }) {
  return <span className={cn('text-xs', TONE[level])}>{level}</span>
}
