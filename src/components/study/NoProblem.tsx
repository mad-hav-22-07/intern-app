import { BackLink, Missing } from '@/components/ui/Page'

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
