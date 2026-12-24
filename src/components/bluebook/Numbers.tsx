import type { Company } from '@shared/contracts/bluebook'
import { Card } from '@/components/ui/Card'
import { ROLES } from '@/data/roles'
import {
  cutoffOf,
  hasRound,
  monthlyStipendOf,
  resourcesNamed,
  roundsOf,
  spread,
  type Spread,
} from '@shared/bluebookInsights'
import { rupees } from '@/lib/bluebookView'
import { cn } from '@/lib/cn'

const head = 'px-3 py-2.5 text-left align-bottom text-xs font-medium text-muted'
const CGPA_AXIS = { from: 6, to: 9 }

type Axis = { from: number; to: number }

function AxisEnds({ axis, show }: { axis: Axis; show: (n: number) => string }) {
  return (
    <span className="mt-1 flex justify-between font-normal tabular-nums">
      <span>{show(axis.from)}</span>
      <span>{show(axis.to)}</span>
    </span>
  )
}

/** A line from the lowest to the highest value with a dot at the median. */
function RangeCell({
  spread: s,
  of,
  axis,
  show,
}: {
  spread: Spread | null
  of: number
  axis: Axis
  show: (n: number) => string
}) {
  if (!s) return <td className="px-3 py-3 text-muted">None of {of} say</td>
  const at = (n: number) => `${((n - axis.from) / (axis.to - axis.from)) * 100}%`
  return (
    <td className="px-3 py-3">
      <p>
        <span className="font-medium">{show(s.median)}</span>
        <span className="ml-2 text-xs text-muted">
          {s.low < s.high && `${show(s.low)} to ${show(s.high)}, `}
          {s.count} of {of}
        </span>
      </p>
      <div className="relative mx-1.5 mt-2 h-3" aria-hidden>
        <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
        <span
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent/35"
          style={{ left: at(s.low), width: `calc(${at(s.high)} - ${at(s.low)})` }}
        />
        <span
          className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-surface"
          style={{ left: at(s.median) }}
        />
      </div>
    </td>
  )
}

function Share({ entries, test }: { entries: Company[]; test: (c: Company) => boolean }) {
  return (
    <td className="px-3 py-3 tabular-nums">
      {entries.filter(test).length}
      <span className="text-muted"> of {entries.length}</span>
    </td>
  )
}

export function Numbers({ companies }: { companies: Company[] }) {
  const rows = ROLES.map((role) => ({
    role,
    entries: companies.filter((c) => c.profile === role.id),
  })).filter((row) => row.entries.length > 0)

  const highestStipend = Math.max(...companies.map((c) => monthlyStipendOf(c) ?? 0))
  const stipendAxis = { from: 0, to: Math.max(100_000, Math.ceil(highestStipend / 100_000) * 100_000) }

  const withPreparation = companies.filter((c) => c.prepareTopics?.length).length
  const resources = resourcesNamed(companies)
  const most = resources[0]?.count

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <table className="w-full table-fixed text-[13px]">
          <thead className="border-b border-line bg-surface-2">
            <tr>
              <th scope="col" className={cn(head, 'w-[13%]')}>Profile</th>
              <th scope="col" className={head}>
                Median CGPA cutoff
                <AxisEnds axis={CGPA_AXIS} show={String} />
              </th>
              <th scope="col" className={cn(head, 'w-[31%]')}>
                Median monthly stipend
                <AxisEnds axis={stipendAxis} show={rupees} />
              </th>
              <th scope="col" className={cn(head, 'w-[8%]')}>Median rounds</th>
              <th scope="col" className={cn(head, 'w-[9%]')}>With a test</th>
              <th scope="col" className={cn(head, 'w-[9%]')}>With a group discussion</th>
              <th scope="col" className={cn(head, 'w-[9%]')}>Open to all branches</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {rows.map(({ role, entries }) => (
              <tr key={role.id} className="align-top">
                <th scope="row" className="px-3 py-3 text-left font-medium">
                  {role.label}
                  <span className="block text-xs font-normal text-muted">
                    {entries.length === 1 ? '1 entry' : `${entries.length} entries`}
                  </span>
                </th>
                <RangeCell
                  spread={spread(entries, cutoffOf)}
                  of={entries.length}
                  axis={CGPA_AXIS}
                  show={String}
                />
                <RangeCell
                  spread={spread(entries, monthlyStipendOf)}
                  of={entries.length}
                  axis={stipendAxis}
                  show={rupees}
                />
                <td className="px-3 py-3 tabular-nums">{spread(entries, roundsOf)?.median}</td>
                <Share entries={entries} test={(c) => hasRound(c, 'test')} />
                <Share entries={entries} test={(c) => hasRound(c, 'discussion')} />
                <Share entries={entries} test={(c) => !!c.allBranches} />
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="max-w-3xl text-xs leading-relaxed text-muted">
        The line runs from the lowest to the highest value and the dot is the median. "20 of 52" means
        20 of the 52 entries give the number. Cutoffs the book calls preferred, expected or informal
        aren't counted, and neither are stipends given as a total or in another currency.
      </p>

      {most && (
        <Card className="p-5">
          <h2 className="text-sm font-semibold">Practice material students name</h2>
          <p className="mt-0.5 text-xs text-muted">
            Entries that mention each one, out of the {withPreparation} that say how to prepare
          </p>
          <table className="mt-3 w-full max-w-3xl text-[13px]">
            <tbody>
              {resources.map((r) => (
                <tr key={r.name}>
                  <th scope="row" className="w-72 py-1 pr-4 text-left font-normal">{r.name}</th>
                  <td className="py-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 rounded-r bg-accent"
                        style={{ width: `${(r.count / most) * 90}%` }}
                        aria-hidden
                      />
                      <span className="tabular-nums">{r.count}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
