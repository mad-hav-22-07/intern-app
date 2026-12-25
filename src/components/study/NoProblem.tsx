import { PhoneBar } from '@/components/layout/Nav'
import { BackLink, Missing } from '@/components/ui/Page'
import { useWide } from '@/hooks/useWide'

/** For an address under Practice that has no problem or case. */
export function NoProblem() {
  return (
    <>
      <BackLink to="/practice">Practice</BackLink>
      <Missing
        title="There is no problem at this address"
        sub="It may have been renamed. Practice lists every problem on the site."
        to="/practice"
        action="Go to Practice"
      />
    </>
  )
}

/** The same outside the site's frame, where a phone would have no menu. */
export function NoProblemAlone() {
  const wide = useWide()
  return (
    <>
      {!wide && <PhoneBar />}
      <main className="px-12 py-10 max-lg:px-(--edge) max-lg:py-6">
        <NoProblem />
      </main>
    </>
  )
}
