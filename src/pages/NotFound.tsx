import { Missing } from '@/components/ui/Page'
import { useWide } from '@/hooks/useWide'

export default function NotFound() {
  const wide = useWide()
  return (
    <Missing
      title="There is no page at this address"
      sub={`The link may be old, or mistyped. Every page is in ${wide ? 'the list on the left' : 'the menu'}.`}
      to="/"
      action="Go to Home"
    />
  )
}
