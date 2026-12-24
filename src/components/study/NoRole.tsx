import { Link } from 'react-router-dom'
import { buttonClass } from '@/components/ui/Button'
import { EmptyState, PageHeader } from '@/components/ui/Page'

/** For pages that show one role, before the student has picked any. */
export function NoRole({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState
        title="Choose your roles first"
        sub="This page shows one role at a time, starting with the first one you pick."
        action={
          <Link to="/" className={buttonClass('primary')}>
            Choose roles
          </Link>
        }
      />
    </>
  )
}
