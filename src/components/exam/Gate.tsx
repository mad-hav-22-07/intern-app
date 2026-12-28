import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { PageHeader, SectionTitle } from '@/components/ui/Page'
import { keepFocus } from '@/lib/keepFocus'
import { BackToList } from './BackToList'

/** A paper before its clock starts: what is in it, the rules, and the button. */
export function Gate({
  title,
  sub,
  rules,
  start,
  onStart,
  inChallenge = false,
  children,
}: {
  title: string
  sub: string
  rules: string[]
  start: string
  onStart: () => void
  inChallenge?: boolean
  children?: ReactNode
}) {
  return (
    <>
      <BackToList inChallenge={inChallenge} />
      <PageHeader title={title} sub={sub} />
      <div className="space-y-8">
        {children}
        <section>
          <SectionTitle>Before you start</SectionTitle>
          <ul className="list-disc space-y-2 border-t border-line pl-4 pt-4 text-sm marker:text-muted">
            {rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </section>
        <Button
          variant="primary"
          size="lg"
          onClick={() => {
            keepFocus()
            onStart()
          }}
        >
          {start}
        </Button>
      </div>
    </>
  )
}
