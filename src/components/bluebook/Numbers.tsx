import type { Company } from '@shared/contracts/bluebook'
import { SectionTitle } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
import { ROLES, type Role } from '@/data/roles'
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

/** A line from the lowest to the highest value with a dot at the median. A phone has the ends of the axis beside it. */
function RangeCell({
  spread: s,
  of,
  axis,
  show,
  label,
}: {
  spread: Spread | null
  of: number
  axis: Axis
  show: (n: number) => string
  label: string
}) {
  if (!s) return <Td label={label} className={cn(share, 'text-muted')}>None of {of} say</Td>
  const at = (n: number) => `${((n - axis.from) / (axis.to - axis.from)) * 100}%`
  return (
    <Td label={label} className="max-lg:basis-full max-lg:flex-wrap max-lg:*:basis-full">
      <p>
        <span className="font-medium">{show(s.median)}</span>
        <span className="ml-2 text-xs text-muted">
          {s.low < s.high && `${show(s.low)} to ${show(s.high)}, `}
          {s.count} of {of}
        </span>
      </p>
      <div className="max-lg:mt-1 max-lg:mb-2 max-lg:flex max-lg:items-center max-lg:gap-2">
        <span className="text-xs text-muted lg:hidden">{show(axis.from)}</span>
        <div className="relative mx-1.5 mt-2 h-3 max-lg:mt-0 max-lg:grow" aria-hidden>
          <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
          <span
            className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-mark/30"
            style={{ left: at(s.low), width: `calc(${at(s.high)} - ${at(s.low)})` }}
          />
          <span
            className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mark"
            style={{ left: at(s.median) }}
          />
        </div>
        <span className="text-xs text-muted lg:hidden">{show(axis.to)}</span>
      </div>
    </Td>
  )
}

/** On a phone the figures stand in line, after the longest label. */
const share = 'max-lg:basis-full max-lg:before:w-40 sm:max-lg:basis-[calc(50%-1rem)]'

function Share({ entries, test, label }: { entries: Company[]; test: (c: Company) => boolean; label: string }) {
  return (
    <Td label={label} className={cn(share, 'tabular-nums')}>
      {entries.filter(test).length}
      <span className="text-muted"> of {entries.length}</span>
    </Td>
  )
}

/** The role's numbers beside every other role's, then what its students practised with. */
export function Numbers({ shown, list, inEveryRole }: { shown?: Role; list: Company[]; inEveryRole: Company[] }) {
  const rows = [...ROLES]
    .sort((a, b) => Number(b === shown) - Number(a === shown))
    .map((role) => ({ role, entries: inEveryRole.filter((c) => c.profile === role.id) }))
    .filter((row) => row.entries.length > 0)

  const highestStipend = Math.max(...inEveryRole.map((c) => monthlyStipendOf(c) ?? 0))
  const stipendAxis = { from: 0, to: Math.max(100_000, Math.ceil(highestStipend / 100_000) * 100_000) }

  const withPreparation = list.filter((c) => c.prepareTopics?.length).length
  const resources = resourcesNamed(list)
  const most = resources[0]?.count

  return (
    <div className="space-y-10">
      <section>
        <SectionTitle>{shown ? `${shown.label} next to the other roles` : 'Role by role'}</SectionTitle>
        <Table>
          <thead className="align-bottom">
            <tr>
              <Th className="w-32">Role</Th>
              <Th>
                Median CGPA cutoff
                <AxisEnds axis={CGPA_AXIS} show={String} />
              </Th>
              <Th className="w-[30%]">
                Median monthly stipend
                <AxisEnds axis={stipendAxis} show={rupees} />
              </Th>
              <Th className="w-20">Median rounds</Th>
              <Th className="w-24">With a test</Th>
              <Th className="w-28">With a group discussion</Th>
              <Th className="w-24">Open to all branches</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ role, entries }) => (
              <tr key={role.id} className="relative isolate align-top">
                <Td
                  main
                  className={cn(
                    role === shown &&
                      'before:absolute before:-inset-x-3 before:inset-y-0 before:-z-10 before:rounded-lg before:bg-accent-soft',
                  )}
                >
                  <span className={role === shown ? 'font-semibold' : 'font-medium'}>{role.label}</span>
                  <span className="block text-xs text-muted">
                    {entries.length === 1 ? '1 entry' : `${entries.length} entries`}
                  </span>
                </Td>
                <RangeCell spread={spread(entries, cutoffOf)} of={entries.length} axis={CGPA_AXIS} show={String} label="Median CGPA cutoff" />
                <RangeCell spread={spread(entries, monthlyStipendOf)} of={entries.length} axis={stipendAxis} show={rupees} label="Median monthly stipend" />
                <Td label="Median rounds" className={cn(share, 'tabular-nums')}>{spread(entries, roundsOf)?.median}</Td>
                <Share entries={entries} test={(c) => hasRound(c, 'test')} label="With a test" />
                <Share entries={entries} test={(c) => hasRound(c, 'discussion')} label="With a group discussion" />
                <Share entries={entries} test={(c) => !!c.allBranches} label="Open to all branches" />
              </tr>
            ))}
          </tbody>
        </Table>
        <p className="mt-4 max-w-3xl text-xs text-muted">
          The line runs from the lowest to the highest value and the dot is the median. “20 of 52” means 20 of
          the 52 entries give the number. Cutoffs the book calls preferred, expected or informal aren’t counted,
          and neither are stipends given as a total or in another currency.
        </p>
      </section>

      {most && (
        <section>
          <SectionTitle>{shown ? `What ${shown.label} students say to practise with` : 'What students say to practise with'}</SectionTitle>
          <p className="-mt-2 mb-4 text-xs text-muted">
            Entries that mention each one, out of the {withPreparation} that say how to prepare
          </p>
          <table className="w-full max-w-3xl text-sm max-sm:block max-sm:[&_:is(tbody,tr,th,td)]:block">
            <tbody>
              {resources.map((r) => (
                <tr key={r.name}>
                  <th scope="row" className="w-72 py-1.5 pr-4 text-left font-normal max-sm:w-auto max-sm:pb-0">{r.name}</th>
                  <td className="py-1.5 max-sm:pt-0.5">
                    <div className="flex items-center gap-2">
                      <span className="h-3 rounded-r bg-mark" style={{ width: `${(r.count / most) * 90}%` }} aria-hidden />
                      <span className="text-xs tabular-nums">{r.count}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
