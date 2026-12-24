import type { ItemDifficulty } from '@/data/quant'
import { cn } from '@/lib/cn'

const COLOR: Record<ItemDifficulty, string> = {
  Easy: 'text-accent',
  Medium: 'text-warn',
  Hard: 'text-danger',
  Deadly: 'text-danger',
}

export function Difficulty({ level }: { level: ItemDifficulty }) {
  return <span className={cn('text-xs font-medium', COLOR[level])}>{level}</span>
}
