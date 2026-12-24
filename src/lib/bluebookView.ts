import type { BlueBookEdition, Company } from '@shared/contracts/bluebook'
import type { RoleId } from '@shared/contracts/common'
import { cutoffOf, monthlyStipendOf, roundsOf, takesBranch } from '@shared/bluebookInsights'

const NONE = /^no cgpa (cutoff|criteria)( specified)?$/i
const UNKNOWN = /^(n\/?a|not (known|mentioned|(explicitly )?specified))$/i

/** Null when the book prints "NA" or "Not specified", so it isn't shown as if it were a value. */
export const stated = (text?: string) => (text && !UNKNOWN.test(text) ? text : null)

/** A cutoff as the book prints it. Null when it doesn't say, which isn't "no cutoff". */
export function cutoffLabel(c: Company): string | null {
  const text = stated(c.cgpaCutoff)
  return text && NONE.test(text) ? 'No cutoff' : text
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
  rounds: roundsOf,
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
