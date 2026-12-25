import { useMemo } from 'react'
import type { Company } from '@shared/contracts/bluebook'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { RoleSelect } from '@/components/study/RoleSelect'
import { Button } from '@/components/ui/Button'
import { SearchField, Select } from '@/components/ui/Field'
import { EmptyState, FilterBar } from '@/components/ui/Page'
import { BRANCHES, SEASONS, useCompanies } from '@/data/bluebook'
import { ROLES } from '@/data/roles'
import type { useFilterParams } from '@/hooks/useFilterParams'
import { useShownRole } from '@/hooks/useShownRole'
import { useWide } from '@/hooks/useWide'
import { byCompany, filterCompanies, isSortKey, sortCompanies, type SortKey } from '@/lib/bluebookView'
import { CompanyTable } from './CompanyTable'
import { Numbers } from './Numbers'

const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`

/** For a phone, which has no column headings to press. */
const ORDERS = [
  ['', 'By name'],
  ['-stipend', 'Highest stipend'],
  ['stipend', 'Lowest stipend'],
  ['-cgpa', 'Highest CGPA'],
  ['cgpa', 'Lowest CGPA'],
  ['-offers', 'Most offers'],
  ['offers', 'Fewest offers'],
]

/** The entries of one role, or of every role under its own heading, as a table or as numbers. */
export function Entries({
  filters: { params, set },
  asNumbers,
}: {
  filters: ReturnType<typeof useFilterParams>
  asNumbers: boolean
}) {
  const { companies, error, retry } = useCompanies()
  const { current, shown, addressOf } = useShownRole(params)
  const wide = useWide()

  const season = SEASONS.find((s) => s === params.get('season')) ?? null
  const branch = Object.keys(BRANCHES).find((b) => b === params.get('branch')) ?? null
  const text = params.get('q') ?? ''

  const sortParam = params.get('sort') ?? ''
  const sortKey = sortParam.replace('-', '')
  const sort = isSortKey(sortKey) ? { key: sortKey, descending: sortParam.startsWith('-') } : null
  // Highest first, then lowest first, then back to the order by name.
  const onSort = (key: SortKey) =>
    set({ sort: sort?.key !== key ? `-${key}` : sort.descending ? key : '' })

  const inEveryRole = useMemo(
    () => companies && byCompany(filterCompanies(companies, { season, profile: null, branch, text })),
    [companies, season, branch, text],
  )
  const ofRole = (id: string) => inEveryRole!.filter((c) => c.profile === id)
  const list = inEveryRole && (shown ? ofRole(shown.id) : inEveryRole)
  const elsewhere = list ? inEveryRole.length - list.length : 0
  const table = (rows: Company[]) => (
    <CompanyTable companies={sort ? sortCompanies(rows, sort.key, sort.descending) : rows} sort={sort} onSort={onSort} />
  )
  const blank = wide ? 'A blank means the book doesn’t say.' : 'If a fact is missing, the book doesn’t say.'
  const showAll = <Button onClick={() => set({ profile: addressOf('all') })}>Show all roles</Button>

  return (
    <>
      <FilterBar count={list ? entries(list.length) : undefined}>
        <SearchField
          label="Search companies or topics"
          className="w-64"
          value={text}
          onChange={(q) => set({ q })}
        />
        <RoleSelect shown={shown?.id} onChange={(id) => set({ profile: addressOf(id) })} />
        <div className="w-40">
          <Select aria-label="Season" value={season ?? ''} onChange={(e) => set({ season: e.target.value })}>
            <option value="">Any season</option>
            {SEASONS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </div>
        <div className="w-44">
          <Select aria-label="Branch" value={branch ?? ''} onChange={(e) => set({ branch: e.target.value })}>
            <option value="">Any branch</option>
            {Object.entries(BRANCHES).map(([code, name]) => (
              <option key={code} value={code}>{name}</option>
            ))}
          </Select>
        </div>
        {!wide && !asNumbers && (
          <div className="w-44">
            <Select aria-label="Sort by" value={sort ? sortParam : ''} onChange={(e) => set({ sort: e.target.value })}>
              {ORDERS.map(([value, name]) => (
                <option key={value} value={value}>{name}</option>
              ))}
            </Select>
          </div>
        )}
      </FilterBar>

      {error ? (
        <LoadError message={error} onRetry={retry} />
      ) : !list ? (
        <RowSkeletons rows={8} />
      ) : !list.length ? (
        <EmptyState
          title={shown ? `No ${shown.label} entry matches` : 'No entry matches these filters'}
          sub={
            elsewhere
              ? `${entries(elsewhere)} for other roles ${elsewhere === 1 ? 'does' : 'do'}.`
              : 'Clear them, or change one at a time to see which is too narrow.'
          }
          action={elsewhere ? showAll : <Button onClick={() => set({ q: '', season: '', branch: '' })}>Clear filters</Button>}
        />
      ) : asNumbers ? (
        <Numbers shown={shown} list={list} inEveryRole={inEveryRole!} />
      ) : shown ? (
        <>
          {table(list)}
          <div className="mt-6 flex items-center justify-between gap-4 text-xs text-muted max-sm:flex-col max-sm:items-start">
            <p>
              {blank}
              {shown.id === 'sde' && ' Most software roles at trading firms, such as Optiver and Jane Street, are under Quant.'}
            </p>
            {text.trim() && elsewhere > 0 && (
              <p className="flex items-center gap-4">
                {entries(elsewhere)} for other roles match too. {showAll}
              </p>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-12">
          {[...ROLES].sort((a, b) => Number(b === current) - Number(a === current)).map((role) => {
            const rows = ofRole(role.id)
            return (
              rows.length > 0 && (
                <section key={role.id}>
                  <div className="mb-1 flex items-baseline justify-between gap-4">
                    <h2 className="text-xl font-semibold">{role.label}</h2>
                    <p className="shrink-0 text-xs tabular-nums text-muted">{entries(rows.length)}</p>
                  </div>
                  {table(rows)}
                </section>
              )
            )
          })}
          <p className="text-xs text-muted">{blank}</p>
        </div>
      )}
    </>
  )
}
