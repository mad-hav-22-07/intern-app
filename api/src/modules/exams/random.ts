import { createHash } from 'node:crypto'

/**
 * Random choices that repeat for the same key. Every number comes from the full hash of the key,
 * because a shorter state would let someone search for a second key that gives the same paper.
 */
export function randomFrom(key: string) {
  let block = 0
  let numbers: number[] = []

  const below = (n: number) => {
    if (!numbers.length) {
      const hash = createHash('sha256').update(`${key}:${block++}`).digest()
      numbers = Array.from({ length: 8 }, (_, i) => hash.readUInt32BE(i * 4))
    }
    return numbers.pop()! % n
  }

  return {
    between: (low: number, high: number) => low + below(high - low + 1),
    pick: <T>(items: readonly T[]) => items[below(items.length)],
    shuffle: <T>(items: readonly T[]) => {
      const out = [...items]
      for (let i = out.length - 1; i > 0; i--) {
        const j = below(i + 1)
        ;[out[i], out[j]] = [out[j], out[i]]
      }
      return out
    },
  }
}
export type Random = ReturnType<typeof randomFrom>
