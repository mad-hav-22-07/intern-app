import { ArrowUpRight } from 'lucide-react'
import { LoadError } from '@/components/friends/Status'
import { NoRole } from '@/components/study/NoRole'
import { ResourceLink } from '@/components/study/ResourceLink'
import { Button } from '@/components/ui/Button'
import { Select, Tick } from '@/components/ui/Field'
import { EmptyState, FilterBar, PageHeader } from '@/components/ui/Page'
import { Progress } from '@/components/ui/Progress'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { COMMON_SECTION, RESUME_SECTION, type Resource, type ResourceKind } from '@/data/roles'
import { useFilterParams } from '@/hooks/useFilterParams'
import { cn } from '@/lib/cn'
import { KIND, useResourceState, type ResourceState } from '@/lib/useResourceState'

function Row({ resource, state }: { resource: Resource; state: ResourceState }) {
  const { toggleDone } = useApp()
  const { title, by, note, kind, url, track } = resource
  const { isDone, items, effort } = state

  return (
    <li className="stack-row flex items-start gap-4 py-3.5 first:pt-0">
      <ResourceLink resource={resource} className="stack-main group min-w-0 flex-1">
        <span className="text-sm">
          <span
            className={cn(
              'wrap-anywhere font-medium',
              isDone && 'text-muted',
              (track || url) && 'group-hover:underline',
            )}
          >
            {title}
          </span>
          {url && !track && !url.startsWith('/') && (
            <ArrowUpRight className="ml-1 inline size-3.5 text-muted" aria-label="Opens in a new tab" />
          )}
          {by && <span className="ml-2 text-xs text-muted">{by}</span>}
        </span>
        {note && <span className="mt-0.5 block max-w-[70ch] text-xs text-muted">{note}</span>}
      </ResourceLink>

      {/* Fixed widths, so these line up all the way down the page. On an upright phone they share a line under the title. */}
      <span className="w-24 shrink-0 pt-px text-xs text-muted max-sm:w-auto">{KIND[kind]}</span>
      <span className="w-24 shrink-0 pt-px text-xs text-muted first-letter:uppercase max-sm:w-auto">{effort}</span>
      <span className="w-28 shrink-0 pt-px text-xs tabular-nums max-sm:ml-auto max-sm:w-auto">
        {!track && (
          <label className="flex cursor-pointer items-center gap-2 text-muted max-lg:-my-3">
            <Tick tone="correct" checked={isDone} onChange={() => toggleDone(resource.id)} aria-label={`${title} done`} />
            Done
          </label>
        )}
        {items && !items.done && <span className="text-muted">{items.total} items</span>}
        {items && items.done > 0 && (
          <>
            {items.done} of {items.total} done
            <Progress className="mt-1.5" value={(items.done / items.total) * 100} />
          </>
        )}
      </span>
    </li>
  )
}

export default function Material() {
  const { role } = useRole()
  const { stateOf, loading, failed, retry } = useResourceState()
  const { params, set } = useFilterParams()
  if (!role) return <NoRole title="Study material" />

  const kind = params.get('kind') ?? ''
  const todo = params.has('todo')

  const sections = [...role.sections, RESUME_SECTION, COMMON_SECTION].map((section) => {
    const all = section.resources.map((resource) => ({ resource, state: stateOf(resource) }))
    return {
      ...section,
      done: all.filter(({ state }) => state.isDone).length,
      total: all.length,
      rows: all.filter(({ resource, state }) => (!kind || resource.kind === kind) && !(todo && state.isDone)),
    }
  })
  const kinds = [...new Set(sections.flatMap((s) => s.resources.map((r) => r.kind)))]
  const sum = (of: 'done' | 'total') => sections.reduce((n, s) => n + s[of], 0)
  const withRows = sections.filter((s) => s.rows.length)

  return (
    <>
      <PageHeader title="Study material" sub={`What to study for ${role.label}. ${role.tagline}`} />
      <FilterBar count={loading ? undefined : `${sum('done')} of ${sum('total')} done`}>
        <div className="w-44">
          <Select aria-label="Kind" value={kind} onChange={(e) => set({ kind: e.target.value as ResourceKind })}>
            <option value="">Any kind</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {KIND[k]}
              </option>
            ))}
          </Select>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 px-1 text-sm">
          <Tick checked={todo} onChange={(e) => set({ todo: e.target.checked ? '1' : '' })} />
          Not done yet
        </label>
      </FilterBar>
      {failed && (
        <div className="mb-7">
          <LoadError message="Your progress didn’t load. Try again, or reload the page." onRetry={retry} />
        </div>
      )}

      {withRows.map((section) => (
        <section
          key={section.id}
          aria-labelledby={section.id}
          className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-10 border-t border-line py-7"
        >
          <div className="self-start max-lg:mb-4 lg:sticky lg:top-7">
            <h2 id={section.id} className="text-base font-semibold text-balance">
              {section.title}
            </h2>
            <p className="mt-0.5 text-xs tabular-nums text-muted">
              {loading ? `${section.total} in all` : `${section.done} of ${section.total} done`}
            </p>
          </div>
          <ul className="divide-y divide-line-soft">
            {section.rows.map(({ resource, state }) => (
              <Row key={resource.id} resource={resource} state={state} />
            ))}
          </ul>
        </section>
      ))}

      {!withRows.length && (
        <EmptyState
          title={kind ? `No ${KIND[kind as ResourceKind]?.toLowerCase() ?? 'material'} left here` : 'You’ve done all of it'}
          sub="Clear the filters to see everything again."
          action={<Button onClick={() => set({ kind: '', todo: '' })}>Clear filters</Button>}
        />
      )}
    </>
  )
}
