import type { ItemDifficulty } from '@/data/quant'

/** Every row has one, so it stays a plain, quiet word. */
export function Difficulty({ level }: { level: ItemDifficulty }) {
  return <span className="text-xs text-muted">{level}</span>
}
