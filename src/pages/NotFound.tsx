import { Link } from 'react-router-dom'
import { buttonClass } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/Page'

export default function NotFound() {
  return (
    <EmptyState
      className="mx-auto mt-16 max-w-xl"
      title="There is no page at this address"
      sub="The link may be old, or mistyped."
      action={
        <Link to="/" className={buttonClass('primary')}>
          Go to the dashboard
        </Link>
      }
    />
  )
}
