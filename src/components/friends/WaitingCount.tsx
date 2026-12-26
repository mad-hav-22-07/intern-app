import { useChallenges } from '@/context/ChallengesContext'

/** How many challenges and friend requests wait for the student, on a dark bar. */
export function WaitingCount() {
  const { waiting, friendRequests } = useChallenges()
  const all = [
    waiting && `${waiting} ${waiting === 1 ? 'challenge' : 'challenges'} to answer or start`,
    friendRequests && `${friendRequests} friend ${friendRequests === 1 ? 'request' : 'requests'}`,
  ].filter(Boolean)
  return all.length > 0 && (
    <span className="ml-auto min-w-5 rounded-full bg-nav-accent px-1.5 text-center text-2xs font-semibold tabular-nums text-accent-fg">
      <span aria-hidden>{waiting + friendRequests}</span>
      <span className="sr-only"> {all.join(', ')}</span>
    </span>
  )
}
