import { ChevronDown, ChevronUp } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import type { Company } from '@shared/contracts/bluebook'
import { CompanyLogo } from '@/components/ui/CompanyLogo'
import { Table, Td, Th } from '@/components/ui/Table'
import { metaFor } from '@/data/companyMeta'
import { useWide } from '@/hooks/useWide'
import { cutoffLabel, splitNote, stipendLabel, type SortKey } from '@/lib/bluebookView'
import { cn } from '@/lib/cn'

export type Sort = { key: SortKey; descending: boolean }

function Fact({ text }: { text: string | null }) {
  if (!text) return null
  const [value, note] = splitNote(text)
  return (
    <div title={note && `${value} ${note}`}>
      <p className="line-clamp-3 wrap-anywhere tabular-nums">{value}</p>
      {note && <p className="line-clamp-2 wrap-anywhere text-xs text-muted">{note}</p>}
    </div>
  )
}

/** On a phone the facts stand in line under the name. */
const fact = 'max-lg:basis-full max-lg:before:w-21 sm:max-lg:basis-[calc(50%-1rem)]'

/**
 * One entry a row. A company's name is on the first of its entries that stand together. On a phone it is on them all,
 * because the first is soon out of sight.
 */
export function CompanyTable({
  companies,
  sort,
  onSort,
}: {
  companies: Company[]
  sort: Sort | null
  onSort: (key: SortKey) => void
}) {
  const { search } = useLocation()
  const wide = useWide()

  const sortable = (key: SortKey, label: string, width: string) => {
    const active = sort?.key === key
    const Arrow = sort?.descending ? ChevronDown : ChevronUp
    return (
      <Th
        aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined}
        className={cn('sticky top-0 z-10 bg-surface pt-3', width)}
      >
        <button
          type="button"
          onClick={() => onSort(key)}
          title={`Sort by ${label.toLowerCase()}`}
          className={cn('hover:text-ink', active && 'text-ink')}
        >
          {label}
          {active && <Arrow className="ml-0.5 inline size-3.5" aria-hidden />}
        </button>
      </Th>
    )
  }

  return (
    // Separate borders, because joined ones stay behind when the head sticks.
    <Table className="border-separate border-spacing-0 max-lg:[&>tbody>tr]:pl-10">
      <thead>
        <tr>
          <Th className="sticky top-0 z-10 bg-surface pt-3">Company</Th>
          {sortable('cgpa', 'CGPA cutoff', 'w-36 2xl:w-48')}
          {sortable('stipend', 'Stipend', 'w-48 2xl:w-64')}
          <Th className="sticky top-0 z-10 w-36 bg-surface pt-3">Branches</Th>
          {sortable('offers', 'Offers', 'w-20')}
          <Th className="sticky top-0 z-10 w-24 bg-surface pt-3">Season</Th>
        </tr>
      </thead>
      <tbody>
        {companies.map((c, i) => {
          const isRepeat = wide && companies[i - 1]?.name === c.name
          return (
            <tr key={c.id} className="group relative isolate align-top">
              <Td
                main
                className={cn(
                  'before:absolute before:-inset-x-3 before:inset-y-0 before:-z-10 before:rounded-lg group-hover:before:bg-surface-2 max-lg:-ml-10',
                  companies[i + 1]?.name === c.name && 'border-b-transparent',
                )}
              >
                <div className="flex gap-3">
                  {isRepeat ? (
                    <span className="w-7 shrink-0" />
                  ) : (
                    <CompanyLogo name={c.name} domain={metaFor(c.name)?.domain} size={28} />
                  )}
                  <Link
                    to={`/blue-book/${c.id}`}
                    state={{ list: search }}
                    className="min-w-0 outline-offset-[-2px] after:absolute after:inset-0"
                  >
                    <span className={isRepeat ? 'sr-only' : 'line-clamp-2 font-medium'}>{c.name}</span>{' '}
                    <span className="line-clamp-2 text-xs text-muted max-lg:line-clamp-none">
                      {c.role}
                      {!wide && <>{'\u00a0'}· <span className="whitespace-nowrap">{c.edition}</span></>}
                    </span>
                  </Link>
                </div>
              </Td>
              <Td label="CGPA cutoff" className={fact}><Fact text={cutoffLabel(c)} /></Td>
              <Td label="Stipend" className={fact}><Fact text={stipendLabel(c)} /></Td>
              <Td label="Branches" className={cn(fact, 'text-muted')}>{c.allBranches ? 'All' : c.depts.join(', ')}</Td>
              <Td label="Offers" className={cn(fact, 'tabular-nums')}>{c.offers}</Td>
              <Td className="text-xs text-muted max-lg:hidden">{c.edition}</Td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
