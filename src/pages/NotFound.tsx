import { Missing } from '@/components/ui/Page'

export default function NotFound() {
  return (
    <Missing
      title="There is no page at this address"
      sub="The link may be old, or mistyped. Every page is in the list on the left."
      to="/"
      action="Go to Home"
    />
  )
}
