import { Link } from 'react-router-dom'
import { buttonClass } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/Page'

export default function NotFound() {
  return (
    <>
      <PageHeader
        title="There is no page at this address"
        sub="The link may be old, or mistyped. Every page is in the list on the left."
      />
      <Link to="/" className={buttonClass('primary')}>
        Go to Home
      </Link>
    </>
  )
}
