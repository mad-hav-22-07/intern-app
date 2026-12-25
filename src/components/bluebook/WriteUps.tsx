import { useMemo } from 'react'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { RoleSelect } from '@/components/study/RoleSelect'
import { Button } from '@/components/ui/Button'
import { SearchField } from '@/components/ui/Field'
import { EmptyState, FilterBar } from '@/components/ui/Page'
import { TopicNav } from '@/components/ui/TopicNav'
import type { useFilterParams } from '@/hooks/useFilterParams'
import { useShownRole } from '@/hooks/useShownRole'
import { useWriteUps } from '@/hooks/useWriteUps'
import { filterWriteUps, partOf, PARTS, type Part } from '@/lib/writeUpsView'
import { WriteUpList } from './WriteUpList'

const NAMES = Object.keys(PARTS) as Part[]
const pages = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`

/** Pages on other sites. One part is open at a time, or all of them during a search. */
export function WriteUps({ filters: { params, set } }: { filters: ReturnType<typeof useFilterParams> }) {
  const { loaded, failed, retry } = useWriteUps()
  const { shown, addressOf } = useShownRole(params)
  const text = params.get('q') ?? ''
  const asked = NAMES.find((part) => part === params.get('kind'))

  const found = useMemo(
    () => loaded && filterWriteUps(loaded.WRITE_UPS, { role: shown?.id ?? '', text }),
    [loaded, shown, text],
  )
  const inPart = (part: Part) => found!.filter((w) => partOf(w) === part)
  const open = asked ?? (text.trim() ? undefined : NAMES[0])
  const parts = found ? (open ? [open] : NAMES).filter((part) => inPart(part).length) : []

  const linkTo = (part: string) => {
    const to = new URLSearchParams(params)
    if (part) to.set('kind', part)
    else to.delete('kind')
    return `?${to}`
  }
  const topicOf = (part: Part) => ({ id: part, title: PARTS[part], to: linkTo(part), done: 0, total: inPart(part).length })

  return (
    <>
      <FilterBar count={found ? pages(found.length) : undefined}>
        <SearchField
          label="Search write-ups and guides"
          className="w-64 max-lg:w-72"
          value={text}
          onChange={(q) => set({ q, kind: '' })}
        />
        <RoleSelect shown={shown?.id} onChange={(id) => set({ profile: addressOf(id) })} />
      </FilterBar>

      {failed ? (
        <LoadError message="The list didn’t load. Check your connection, then try again." onRetry={retry} />
      ) : !found ? (
        <RowSkeletons rows={8} />
      ) : (
        <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-10">
          <TopicNav
            current={open ?? ''}
            groups={[
              {
                topics: [
                  ...(text.trim() ? [{ id: '', title: 'All matches', to: linkTo(''), done: 0, total: found.length }] : []),
                  ...NAMES.map(topicOf),
                ],
              },
            ]}
          />
          <div className="space-y-12">
            {parts.map((part, i) => (
              <section key={part}>
                <div className="flex items-baseline justify-between gap-4 max-sm:flex-col max-sm:gap-0.5">
                  <h2 className="text-xl font-semibold">{PARTS[part]}</h2>
                  <p className="shrink-0 text-xs tabular-nums text-muted">
                    {i === 0 && 'On other sites, not from our Blue Book'}
                  </p>
                </div>
                <WriteUpList writeUps={inPart(part)} />
              </section>
            ))}
            {!parts.length && (
              <EmptyState
                title={`No page matches${open ? ` in ${PARTS[open]}` : ''}`}
                sub="Try fewer words, another part of the list, or another role."
                action={<Button onClick={() => set({ q: '', kind: '', profile: '' })}>Clear filters</Button>}
              />
            )}
          </div>
        </div>
      )}
    </>
  )
}
