import type { WriteUp, WriteUpKind } from '@/data/writeUps'

export const KINDS: Record<WriteUpKind, string> = {
  experience: 'Write-up',
  guide: 'Guide',
  practice: 'Practice',
  questions: 'Question list',
  course: 'Course',
  video: 'Video',
  advice: 'Advice',
}

/** Tests and rounds have changed too much since 2023 to rely on a page from then. */
export const isOld = ({ date }: WriteUp) => date !== undefined && date < '2024'

export function whenLabel({ date }: WriteUp) {
  if (!date) return 'Undated'
  if (date.length === 4) return date
  return new Date(date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

const plain = (text: string) => text.toLowerCase().replaceAll('’', "'")

export type WriteUpFilters = { role: string; kind: string; text: string }

/** Empty means any. The kind `official` is whatever a company published itself. */
export function filterWriteUps(all: WriteUp[], { role, kind, text }: WriteUpFilters) {
  const words = plain(text).split(/\s+/)
  return all.filter((w) => {
    const searched = plain(`${w.title} ${w.companies.join(' ')} ${w.learn}`)
    return (
      (!role || w.roles.some((r) => r === role)) &&
      (!kind || (kind === 'official' ? w.official : w.kind === kind)) &&
      words.every((word) => searched.includes(word))
    )
  })
}
