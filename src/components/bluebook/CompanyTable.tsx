import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import type { Company } from '@shared/contracts/bluebook'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { CompanyLogo } from '@/components/ui/CompanyLogo'
import { metaFor } from '@/data/companyMeta'
import { ROLE_MAP } from '@/data/roles'
import { cutoffLabel, stated, type SortKey } from '@/lib/bluebookView'
import { cn } from '@/lib/cn'

const FIRST_ROWS = 50
const head = 'px-3 py-2.5 text-left text-xs font-medium text-muted'

export type Sort = { key: SortKey; descending: boolean }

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
  const [showAll, setShowAll] = useState(false)
  const rows = showAll ? companies : companies.slice(0, FIRST_ROWS)

  const sortable = (key: SortKey, label: string, width: string) => {
    const active = sort?.key === key
    const Arrow = sort?.descending ? ChevronDown : ChevronUp
    return (
      <th
        scope="col"
        aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined}
        className={cn(head, width)}
      >
        <button onClick={() => onSort(key)} className={cn('hover:text-ink', active && 'text-ink')}>
          {label}
          {active && <Arrow className="ml-0.5 inline size-3.5" aria-hidden />}
        </button>
      </th>
    )
  }

  return (
    <>
      <Card className="overflow-hidden">
        <table className="w-full table-fixed text-[13px]">
          <thead className="border-b border-line bg-surface-2">
            <tr>
              <th scope="col" className={head}>Company</th>
              <th scope="col" className={cn(head, 'w-[11%]')}>Profile</th>
              <th scope="col" className={cn(head, 'w-[10%]')}>Season</th>
              {sortable('cgpa', 'CGPA', 'w-[13%]')}
              {sortable('stipend', 'Stipend', 'w-[17%]')}
              {sortable('rounds', 'Rounds', 'w-[7%]')}
              <th scope="col" className={cn(head, 'w-[12%]')}>Branches</th>
              {sortable('offers', 'Offers', 'w-[7%]')}
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {rows.map((c) => (
              <tr key={c.id} className="relative align-top hover:bg-surface-2">
                <td className="px-3 py-2.5">
                  <div className="flex gap-2.5">
                    <CompanyLogo name={c.name} domain={metaFor(c.name)?.domain} size={28} />
                    <div className="min-w-0">
                      <Link
                        to={`/blue-book/${c.id}`}
                        state={{ list: search }}
                        className="line-clamp-2 font-medium after:absolute after:inset-0"
                      >
                        {c.name}
                      </Link>
                      <p className="line-clamp-2 text-xs text-muted">{c.role}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2.5">{ROLE_MAP[c.profile].label}</td>
                <td className="px-3 py-2.5 text-muted">{c.edition}</td>
                <td className="px-3 py-2.5">
                  <span className="line-clamp-2 break-words">{cutoffLabel(c)}</span>
                </td>
                <td className="px-3 py-2.5">
                  <span className="line-clamp-2 break-words">{stated(c.stipend)}</span>
                </td>
                <td className="px-3 py-2.5 tabular-nums">{c.rounds.length || ''}</td>
                <td className="px-3 py-2.5 text-muted">{c.allBranches ? 'All' : c.depts.join(', ')}</td>
                <td className="px-3 py-2.5 tabular-nums">{c.offers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="flex items-center justify-between gap-4 text-xs text-muted">
        <p>A blank means the book doesn't say.</p>
        {rows.length < companies.length && (
          <Button size="sm" onClick={() => setShowAll(true)}>
            Show all {companies.length}
          </Button>
        )}
      </div>
    </>
  )
}
