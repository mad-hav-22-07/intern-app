import type { Company } from '@shared/contracts/bluebook'
import type { RoleId } from '@shared/contracts/common'
import { cutoffOf, monthlyStipendOf, roundsOf, spread } from '@shared/bluebookInsights'
import { COMPANIES } from '../../../data/bluebook'
import { onePerCompany, type Metric, type Reading } from './question'
import { fits } from './search'

const PROFILE_NAMES: Record<RoleId, string> = {
  sde: 'SDE',
  quant: 'quant',
  consult: 'consulting',
  finance: 'finance',
  aiml: 'AI/ML',
  fmcg: 'FMCG',
  core: 'core',
}

const METRICS: Record<
  Metric,
  { name: string; read: (c: Company) => number | null; show: (n: number) => string; basis: string }
> = {
  cutoff: {
    name: 'CGPA cutoff',
    read: cutoffOf,
    show: (n) => String(n),
    basis: 'state a firm cutoff',
  },
  stipend: {
    name: 'monthly stipend',
    read: monthlyStipendOf,
    show: (n) => `₹${n.toLocaleString('en-IN')}`,
    basis: 'print rupees a month',
  },
  rounds: {
    name: 'number of selection rounds',
    read: roundsOf,
    show: (n) => String(n),
    basis: 'list their rounds',
  },
}

const NAMES_SHOWN = 15
const RANKED = 5

const nameList = (entries: Company[]) => {
  const names = onePerCompany(entries).map((c) => c.name.replace(/\s*\(.*?\)\s*/g, ' ').trim())
  const more = names.length - NAMES_SHOWN
  return names.slice(0, NAMES_SHOWN).join(', ') + (more > 0 ? ` and ${more} more` : '')
}

/** "quant entries open to ME from 2025-26" */
function describe(r: Reading): string {
  const profiles = r.profiles.map((p) => PROFILE_NAMES[p]).join(' and ')
  return [
    profiles,
    'entries',
    r.depts.length && `open to ${r.depts.join(' and ')}`,
    r.editions.length && `from ${r.editions.join(' and ')}`,
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * Answers a question about counts, typical values or extremes from every entry it covers. Null
 * when the question names a company or says anything the fixed rules don't understand.
 */
export function computedAnswer(r: Reading): string | null {
  if (r.rest.length || r.named.length) return null

  if (r.cgpa !== null) {
    const open = COMPANIES.filter((c) => fits(c, r))
    const scope = { ...r, cgpa: null }
    const unstated = COMPANIES.filter((c) => fits(c, scope) && cutoffOf(c) === null).length
    return (
      `${open.length} ${describe(r)} state a cutoff of ${r.cgpa} or lower` +
      (open.length ? `: ${nameList(open)}.` : '.') +
      ` Another ${unstated} don’t state a firm cutoff.`
    )
  }

  const scope = COMPANIES.filter((c) => fits(c, r))
  if (r.metric) {
    const { name, read, show, basis } = METRICS[r.metric]
    const withNumber = scope.filter((c) => read(c) !== null)
    if (!withNumber.length) return `None of the ${scope.length} ${describe(r)} ${basis}.`

    if (r.shape === 'highest' || r.shape === 'lowest') {
      const sign = r.shape === 'highest' ? -1 : 1
      const ranked = onePerCompany(withNumber.sort((a, b) => sign * (read(a)! - read(b)!))).slice(0, RANKED)
      const items = ranked.map((c) => `${c.name}, ${c.role}: ${show(read(c)!)} (${c.edition})`)
      return (
        `The ${r.shape} ${name} by company, from the ${withNumber.length} of ${scope.length} ` +
        `${describe(r)} that ${basis}:\n${items.join('\n')}`
      )
    }

    // One line per profile, so "quant or sde" is a comparison and not one blended number.
    const lines = (r.profiles.length ? r.profiles : [null]).map((profile) => {
      const reading = profile ? { ...r, profiles: [profile] } : r
      const entries = COMPANIES.filter((c) => fits(c, reading))
      const s = spread(entries, read)
      if (!s) return `None of the ${entries.length} ${describe(reading)} ${basis}.`
      if (s.count === 1) {
        return `Only 1 of the ${entries.length} ${describe(reading)} gives a ${name}: ${show(s.median)}.`
      }
      return (
        `The median ${name} is ${show(s.median)}, from the ${s.count} of ${entries.length} ` +
        `${describe(reading)} that ${basis}. The range is ${show(s.low)} to ${show(s.high)}.`
      )
    })
    return lines.join('\n')
  }

  const hasCondition = r.profiles.length || r.depts.length || r.editions.length
  if (r.shape === 'count' || (hasCondition && (r.shape === 'list' || !r.shape))) {
    if (!scope.length) return `There are no ${describe(r)}.`
    return `There are ${scope.length} ${describe(r)}, across ${onePerCompany(scope).length} companies: ${nameList(scope)}.`
  }
  return null
}
