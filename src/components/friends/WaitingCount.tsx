import { useChallenges } from '@/context/ChallengesContext'

/** How many challenges need an answer or can be started, on a dark bar. */
export function WaitingCount() {
  const { waiting } = useChallenges()
  return waiting > 0 && (
    <span className="ml-auto min-w-5 rounded-full bg-nav-accent px-1.5 text-center text-2xs font-semibold tabular-nums text-accent-fg">
      {waiting}
      <span className="sr-only"> {waiting === 1 ? 'challenge' : 'challenges'} to answer or start</span>
    </span>
  )
}
