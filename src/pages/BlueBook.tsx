import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CompanyTable } from '@/components/bluebook/CompanyTable'
import { Numbers } from '@/components/bluebook/Numbers'
import { WriteUpList } from '@/components/bluebook/WriteUpList'
import { Button, buttonClass } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { BRANCHES, SEASONS, useCompanies } from '@/data/bluebook'
import { ROLES } from '@/data/roles'
import { useFilterParams } from '@/hooks/useFilterParams'
import { useWriteUps } from '@/hooks/useWriteUps'
import { filterCompanies, isSortKey, sortCompanies, type SortKey } from '@/lib/bluebookView'
import { filterWriteUps, KINDS } from '@/lib/writeUpsView'

const NO_FILTERS = { season: '', profile: '', branch: '', kind: '', q: '' }
const VIEWS = ['companies', 'numbers', 'links'] as const

export default function BlueBook() {
  const { companies, error, retry } = useCompanies()
  // Filters live in the address, so Back returns to the same list.
  const { params, set } = useFilterParams()

  const season = SEASONS.find((s) => s === params.get('season')) ?? null
  const profile = ROLES.find((r) => r.id === params.get('profile'))?.id ?? null
  const branch = Object.keys(BRANCHES).find((b) => b === params.get('branch')) ?? null
  const text = params.get('q') ?? ''
  const kind = params.get('kind') ?? ''
  const view = VIEWS.find((v) => v === params.get('view')) ?? 'companies'
  const { loaded, failed, retry: retryLinks } = useWriteUps(view === 'links')

  const sortParam = params.get('sort') ?? ''
  const sortKey = sortParam.replace('-', '')
  const sort = isSortKey(sortKey) ? { key: sortKey, descending: sortParam.startsWith('-') } : null

  const shown = useMemo(
    () => companies && filterCompanies(companies, { season, profile, branch, text }),
    [companies, season, profile, branch, text],
  )

  const links = useMemo(
    () => loaded && filterWriteUps(loaded.WRITE_UPS, { role: profile ?? '', kind, text }),
    [loaded, profile, kind, text],
  )

  // Highest first, then lowest first, then back to the book's order.
  const onSort = (key: SortKey) =>
    set({ sort: sort?.key !== key ? `-${key}` : sort.descending ? key : '' })

  const roleFilter = (
    <Select aria-label="Role" value={profile ?? ''} onChange={(e) => set({ profile: e.target.value })}>
      <option value="">All roles</option>
      {ROLES.map((r) => (
        <option key={r.id} value={r.id}>{r.label}</option>
      ))}
    </Select>
  )
  const loading = (
    <div className="space-y-3" aria-busy aria-label={view === 'links' ? 'Loading pages' : 'Loading entries'}>
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Blue Book"
        sub="How companies hired interns from IIT Madras over three seasons, summarised from the placement cell's Blue Books."
        actions={
          <Link to={`/assistant${profile ? `?role=${profile}` : ''}`} className={buttonClass()}>
            Ask the assistant
          </Link>
        }
      />

      {view === 'links' ? (
        <div className="grid grid-cols-[1fr_1fr_3fr] gap-2">
          {roleFilter}
          <Select aria-label="Kind" value={kind} onChange={(e) => set({ kind: e.target.value })}>
            <option value="">Any kind</option>
            <option value="official">By the company itself</option>
            {Object.entries(KINDS).map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </Select>
          <Input
            type="search"
            aria-label="Search write-ups and guides"
            placeholder="Search by title, company or what it covers"
            value={text}
            onChange={(e) => set({ q: e.target.value })}
          />
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_1fr_1fr_2fr] gap-2">
          <Select aria-label="Season" value={season ?? ''} onChange={(e) => set({ season: e.target.value })}>
            <option value="">All seasons</option>
            {SEASONS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
          {roleFilter}
          <Select aria-label="Branch" value={branch ?? ''} onChange={(e) => set({ branch: e.target.value })}>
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
            onChange={(e) => set({ q: e.target.value })}
          />
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <Tabs
          label="View"
          value={view}
          onChange={(v) => set({ view: v === 'companies' ? '' : v })}
          items={[
            { value: 'companies', label: 'Companies' },
            { value: 'numbers', label: 'Numbers' },
            { value: 'links', label: 'Write-ups and guides' },
          ]}
        />
        <p className="text-xs text-muted tabular-nums" aria-live="polite">
          {view === 'links'
            ? links && `${links.length} of ${loaded!.WRITE_UPS.length} pages`
            : shown && `${shown.length} of ${companies!.length} entries`}
        </p>
      </div>

      {view === 'links' ? (
        <>
          <p className="text-xs text-muted">
            Pages on other sites: guides by companies, write-ups by students and general advice. None of this is from our Blue Book.
          </p>
          {failed ? (
            <EmptyState
              title="The list didn't load"
              sub="Check your connection, then try again."
              action={<Button onClick={retryLinks}>Try again</Button>}
            />
          ) : !links ? (
            loading
          ) : !links.length ? (
            <EmptyState
              title="No page matches these filters"
              sub="Try fewer words, or clear the filters."
              action={<Button onClick={() => set(NO_FILTERS)}>Clear filters</Button>}
            />
          ) : (
            <WriteUpList key={params.toString()} writeUps={links} />
          )}
        </>
      ) : error ? (
        <EmptyState
          title="The entries didn't load"
          sub={error}
          action={<Button onClick={retry}>Try again</Button>}
        />
      ) : !shown ? (
        loading
      ) : !shown.length ? (
        <EmptyState
          title="No entry matches these filters"
          sub="Clear them, or change one at a time to see which is too narrow."
          action={<Button onClick={() => set(NO_FILTERS)}>Clear filters</Button>}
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
    </div>
  )
}
