import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import type { Company } from '@shared/contracts/bluebook'
import { OutsideLinks } from '@/components/bluebook/OutsideLinks'
import { LoadError } from '@/components/friends/Status'
import { buttonClass } from '@/components/ui/Button'
import { CompanyLogo } from '@/components/ui/CompanyLogo'
import { BackLink, Missing, PageHeader, SectionTitle, Skeleton } from '@/components/ui/Page'
import { BRANCHES, useCompanies } from '@/data/bluebook'
import { metaFor } from '@/data/companyMeta'
import { ROLE_MAP } from '@/data/roles'
import { byCompany, cutoffLabel, stated, stipendLabel } from '@/lib/bluebookView'

function Section({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={className}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </section>
  )
}

/** What decides whether to apply, first. A fact the book doesn't give is left out, because a dash reads like a value. */
function Facts({ c }: { c: Company }) {
  const facts = [
    ['CGPA cutoff', cutoffLabel(c)],
    ['Branches', c.allBranches ? 'All' : c.depts.map((d) => BRANCHES[d] ?? d).join(', ')],
    ['Stipend', stipendLabel(c)],
    ['Full-time CTC', c.ctc],
    ['Location', stated(c.location)],
    ['Slot', c.day],
    ['Applied', c.applied],
    ['Shortlisted', c.shortlisted],
    ['Offers', c.offers],
  ].filter(([, value]) => value !== undefined && value !== null && value !== '')

  return (
    <dl className="divide-y divide-line-soft border-t border-line text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="py-2.5 max-lg:flex max-lg:gap-4">
          <dt className="text-xs text-muted max-lg:w-24 max-lg:shrink-0 max-lg:leading-5.5">{label}</dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function BlueBookCompany() {
  const { companyId } = useParams()
  const { state } = useLocation()
  const { companies, error, retry } = useCompanies()

  const back = <BackLink to={`/blue-book${state?.list ?? ''}`}>Blue Book</BackLink>

  if (error) {
    return (
      <>
        {back}
        <LoadError message={error} onRetry={retry} />
      </>
    )
  }
  if (!companies) {
    return (
      <div aria-busy aria-label="Loading entry">
        {back}
        <Skeleton className="h-8.5 w-72" />
        <Skeleton className="mt-1.5 mb-8 h-5.5 w-96" />
        <Skeleton className="h-72 w-full" />
      </div>
    )
  }

  const c = companies.find((x) => x.id === companyId)
  if (!c) {
    return (
      <>
        {back}
        <Missing
          title="There is no entry at this address"
          sub="The link may be old. Search for the company in the Blue Book."
          to="/blue-book"
          action="Go to Blue Book"
        />
      </>
    )
  }

  const meta = metaFor(c.name)
  const others = byCompany(companies.filter((x) => x.name === c.name && x.id !== c.id))
  const inRole = byCompany(companies.filter((x) => x.profile === c.profile))
  const at = inRole.indexOf(c)
  const [before, after] = [inRole[at - 1], inRole[at + 1]]
  const label = ROLE_MAP[c.profile].label

  return (
    <>
      {back}
      <PageHeader
        title={c.name}
        sub={[c.role, label, c.edition].join(' · ')}
        actions={
          <Link to={`/assistant?company=${encodeURIComponent(c.id)}`} className={buttonClass()}>
            Ask about this company
          </Link>
        }
      />

      {/* On a phone the two columns are one, with the cutoff and pay first and the way to other entries last. */}
      <div className="grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="text-sm leading-relaxed max-lg:contents lg:space-y-10">
          {c.rounds.length > 0 && (
            <Section title="Selection rounds">
              <ol className="divide-y divide-line-soft border-t border-line">
                {c.rounds.map((round, i) => (
                  <li key={i} className="flex gap-4 py-2.5">
                    <span className="w-4 shrink-0 tabular-nums text-muted" aria-hidden>{i + 1}</span>
                    <p className="min-w-0 max-w-[80ch] wrap-anywhere">{round}</p>
                  </li>
                ))}
              </ol>
            </Section>
          )}
          {c.feedback.length > 0 && (
            <Section title="What students said">
              <ul className="max-w-[80ch] list-disc space-y-2 pl-5 marker:text-muted">
                {c.feedback.map((said, i) => (
                  <li key={i}>{said}</li>
                ))}
              </ul>
            </Section>
          )}
          {!!c.prepareTopics?.length && (
            <Section title="What to prepare">
              <ul className="list-disc columns-2 gap-x-10 max-sm:columns-1 pl-5 marker:text-muted">
                {c.prepareTopics.map((topic) => (
                  <li key={topic} className="mb-1.5 break-inside-avoid pr-2">{topic}</li>
                ))}
              </ul>
            </Section>
          )}
          {c.jd && (
            <Section title="The role">
              <p className="max-w-[80ch]">{c.jd}</p>
            </Section>
          )}
          <OutsideLinks key={c.name} company={c.name} />

          <nav aria-label={`Other ${label} entries`} className="flex justify-between gap-10 border-t border-line pt-6 max-lg:order-last max-sm:flex-col max-sm:gap-2">
            {before && (
              <Link to={`/blue-book/${before.id}`} state={state} className="inline-flex min-w-0 items-center gap-2 max-lg:min-h-11 max-sm:max-w-full">
                <ArrowLeft className="size-4 shrink-0 text-muted" />
                <span className="link min-w-0 truncate max-sm:whitespace-normal max-sm:wrap-anywhere">Previous: {before.name}, {before.role}</span>
              </Link>
            )}
            {after && (
              <Link to={`/blue-book/${after.id}`} state={state} className="ml-auto inline-flex min-w-0 items-center gap-2 max-lg:min-h-11 max-sm:ml-0 max-sm:max-w-full">
                <span className="link min-w-0 truncate max-sm:whitespace-normal max-sm:wrap-anywhere">Next: {after.name}, {after.role}</span>
                <ArrowRight className="size-4 shrink-0 text-muted" />
              </Link>
            )}
          </nav>
        </div>

        <div className="max-lg:contents lg:space-y-10">
          <Section title="Cutoff and pay" className="max-lg:order-first">
            <Facts c={c} />
          </Section>
          {others.length > 0 && (
            <Section title={`Other ${c.name} entries`}>
              <ul className="divide-y divide-line-soft border-t border-line text-sm">
                {others.map((o) => (
                  <li key={o.id} className="py-2.5">
                    <Link to={`/blue-book/${o.id}`} state={state} className="tap font-medium hover:underline">
                      {o.role}
                    </Link>
                    <p className="text-xs text-muted">
                      {[o.profile !== c.profile && ROLE_MAP[o.profile].label, o.edition].filter(Boolean).join(', ')}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {(meta?.about || !!meta?.links?.length) && (
            <Section title="About the company">
              <div className="flex gap-3 border-t border-line pt-3 text-sm">
                <CompanyLogo name={c.name} domain={meta.domain} size={28} />
                <div className="min-w-0">
                  <p>{meta.about}</p>
                  <ul className="mt-2 space-y-1.5 max-lg:space-y-6">
                    {meta.links?.map((l) => (
                      <li key={l.url}>
                        <a href={l.url} target="_blank" rel="noreferrer" className="link tap">
                          {l.label}
                        </a>
                        <ArrowUpRight className="ml-1 inline size-3.5 text-muted" aria-label="Opens in a new tab" />
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Section>
          )}
          <p className="text-xs text-muted">Summarised from the {c.edition} Blue Book.</p>
        </div>
      </div>
    </>
  )
}
