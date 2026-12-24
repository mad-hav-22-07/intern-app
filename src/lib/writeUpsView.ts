import type { WriteUp, WriteUpKind } from '@/data/writeUps'

/** What the list is split into, in the order that helps most with one company. */
export const PARTS = {
  experience: 'Write-ups',
  official: 'By the companies',
  guide: 'Guides',
  questions: 'Question lists',
  practice: 'Practice',
  course: 'Courses',
  video: 'Videos',
  advice: 'General advice',
} satisfies Record<WriteUpKind | 'official', string>
export type Part = keyof typeof PARTS

/** What a company published itself is one part, whatever kind of page it is. */
export const partOf = (w: WriteUp): Part => (w.official ? 'official' : w.kind)

/** Tests and rounds have changed too much since 2023 to rely on a page from then. */
export const isOld = ({ date }: WriteUp) => date !== undefined && date < '2024'

export function whenLabel({ date }: WriteUp) {
  if (!date) return 'Undated'
  if (date.length === 4) return date
  return new Date(date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** Newest first, as the list is. Pages too old to rely on are together, and undated ones last. */
export const yearLabel = (w: WriteUp) => (!w.date ? 'Undated' : isOld(w) ? '2023 and earlier, so the rounds may have changed' : w.date.slice(0, 4))

const plain = (text: string) => text.toLowerCase().replaceAll('’', "'")

/** Every word must be in the title, a company or what the page covers. An empty role means any. */
export function filterWriteUps(all: WriteUp[], { role, text }: { role: string; text: string }) {
  const words = plain(text).split(/\s+/)
  return all.filter((w) => {
    const searched = plain(`${w.title} ${w.companies.join(' ')} ${w.learn}`)
    return (
      (!role || w.roles.some((r) => r === role)) &&
      words.every((word) => searched.includes(word))
    )
  })
}
