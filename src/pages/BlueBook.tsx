import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AskBox } from '@/components/bluebook/AskBox'
import { CompanyTable } from '@/components/bluebook/CompanyTable'
import { Numbers } from '@/components/bluebook/Numbers'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { BRANCHES, SEASONS, useCompanies } from '@/data/bluebook'
import { ROLES } from '@/data/roles'
import { filterCompanies, isSortKey, sortCompanies, type SortKey } from '@/lib/bluebookView'

const FILTERS = ['season', 'profile', 'branch', 'q']

export default function BlueBook() {
  const { companies, error, retry } = useCompanies()
  // Filters live in the address, so Back returns to the same list.
  const [params, setParams] = useSearchParams()

  const set = (key: string, value: string) =>
    setParams(
      (current) => {
        if (value) current.set(key, value)
        else current.delete(key)
        return current
      },
      { replace: true },
    )

  const season = SEASONS.find((s) => s === params.get('season')) ?? null
  const profile = ROLES.find((r) => r.id === params.get('profile'))?.id ?? null
  const branch = Object.keys(BRANCHES).find((b) => b === params.get('branch')) ?? null
  const text = params.get('q') ?? ''
  const view = params.get('view') === 'numbers' ? 'numbers' : 'companies'

  const sortParam = params.get('sort') ?? ''
  const sortKey = sortParam.replace('-', '')
  const sort = isSortKey(sortKey) ? { key: sortKey, descending: sortParam.startsWith('-') } : null

  const shown = useMemo(
    () => companies && filterCompanies(companies, { season, profile, branch, text }),
    [companies, season, profile, branch, text],
  )

  // Highest first, then lowest first, then back to the book's order.
  const onSort = (key: SortKey) =>
    set('sort', sort?.key !== key ? `-${key}` : sort.descending ? key : '')

  const clear = () =>
    setParams(
      (current) => {
        FILTERS.forEach((key) => current.delete(key))
        return current
      },
      { replace: true },
    )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Blue Book"
        sub="How companies hired interns from IIT Madras over three seasons, summarised from the placement cell's Blue Books. Please don't share it outside the institute."
      />

      <AskBox profile={profile ?? undefined} edition={season ?? undefined} />

      {error ? (
        <EmptyState
          title="The entries didn't load"
          sub={error}
          action={<Button onClick={retry}>Try again</Button>}
        />
      ) : !shown ? (
        <div className="space-y-3" aria-busy aria-label="Loading entries">
          <Skeleton className="h-10 w-full" />
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_1fr_1fr_2fr] gap-2">
            <Select aria-label="Season" value={season ?? ''} onChange={(e) => set('season', e.target.value)}>
              <option value="">All seasons</option>
              {SEASONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
            <Select aria-label="Profile" value={profile ?? ''} onChange={(e) => set('profile', e.target.value)}>
              <option value="">All profiles</option>
              {ROLES.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </Select>
            <Select aria-label="Branch" value={branch ?? ''} onChange={(e) => set('branch', e.target.value)}>
              <option value="">Any branch</option>
              {Object.entries(BRANCHES).map(([code, name]) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </Select>
            <Input
              type="search"
              aria-label="Filter by company, role or topic"
              placeholder="Filter by company, role or topic"
              value={text}
              onChange={(e) => set('q', e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <Tabs
              label="View"
              value={view}
              onChange={(v) => set('view', v === 'numbers' ? v : '')}
              items={[
                { value: 'companies', label: 'Companies' },
                { value: 'numbers', label: 'Numbers' },
              ]}
            />
            <p className="text-xs text-muted">
              {shown.length} of {companies!.length} entries
            </p>
          </div>

          {!shown.length ? (
            <EmptyState
              title="No entry matches these filters"
              sub="Clear them, or change one at a time to see which is too narrow."
              action={<Button onClick={clear}>Clear filters</Button>}
            />
          ) : view === 'numbers' ? (
            <Numbers companies={shown} />
          ) : (
            <CompanyTable
              companies={sort ? sortCompanies(shown, sort.key, sort.descending) : shown}
              sort={sort}
              onSort={onSort}
            />
          )}
        </>
      )}
    </div>
  )
}
