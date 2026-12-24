import type { BlueBookEdition, Company } from '@shared/contracts/bluebook'
import type { RoleId } from '@shared/contracts/common'
import { cutoffOf, monthlyStipendOf, takesBranch } from '@shared/bluebookInsights'
import { SEASONS } from '@/data/bluebook'

const NONE = /^no cgpa (cutoff|criteria)( specified)?$/i
const UNKNOWN = /^(n\/?a|not (known|mentioned|(explicitly )?specified))$/i

/** Null when the book prints "NA" or "Not specified", so it isn't shown as if it were a value. */
export const stated = (text?: string) => (text && !UNKNOWN.test(text) ? text : null)

/** A cutoff as the book prints it. Null when it doesn't say, which isn't "no cutoff". */
export function cutoffLabel(c: Company): string | null {
  const text = stated(c.cgpaCutoff)
  return text && NONE.test(text) ? 'No cutoff' : text
}

/** An amount as the book prints it, in one way of writing rupees and months. Null when it doesn't say. */
export const stipendLabel = (c: Company) =>
  stated(c.stipend)?.replace(/\bINR\s?/g, '₹').replaceAll('/month', ' a month') ?? null

/**
 * The value first and what the book adds to it second, so a column of values can be read down. One with
 * a value for each branch or degree stays whole.
 */
export function splitNote(text: string): [value: string, note: string] {
  const at = text.search(/ \(| \+ |,? plus |; | — | for (?:a|the) /)
  if (at < 0 || /\), \D?\d/.test(text)) return [text, '']
  const note = text.slice(at).replace(/^[;,—\s]+/, '')
  return [text.slice(0, at), /^\([^()]*\)$/.test(note) ? note.slice(1, -1) : note]
}

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`

export type Filters = {
  season: BlueBookEdition | null
  profile: RoleId | null
  branch: string | null
  text: string
}

export function filterCompanies(companies: Company[], { season, profile, branch, text }: Filters) {
  const wanted = text.trim().toLowerCase()
  return companies.filter(
    (c) =>
      (!season || c.edition === season) &&
      (!profile || c.profile === profile) &&
      (!branch || takesBranch(c, branch)) &&
      (!wanted ||
        [c.name, c.role, ...(c.prepareTopics ?? [])].some((s) => s.toLowerCase().includes(wanted))),
  )
}

const SORTS = {
  cgpa: cutoffOf,
  stipend: monthlyStipendOf,
  offers: (c: Company) => c.offers ?? null,
}
export type SortKey = keyof typeof SORTS

export const isSortKey = (key: string | null): key is SortKey => key !== null && key in SORTS

/** Entries without the number go last in both directions, since the book doesn't say. */
export function sortCompanies(companies: Company[], key: SortKey, descending: boolean): Company[] {
  const read = SORTS[key]
  return [...companies].sort((a, b) => {
    const [x, y] = [read(a), read(b)]
    if (x === null || y === null) return Number(x === null) - Number(y === null)
    return descending ? y - x : x - y
  })
}

const byName = new Intl.Collator('en', { ignorePunctuation: true })

/** By company, and the newest season of each one first, so everything about a company is together. */
export const byCompany = (companies: Company[]) =>
  [...companies].sort((a, b) => byName.compare(a.name, b.name) || SEASONS.indexOf(a.edition) - SEASONS.indexOf(b.edition))
