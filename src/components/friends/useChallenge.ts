import type { Challenge } from '@shared/contracts/friends'
import { useChallenges } from '@/context/ChallengesContext'
import { useApi } from './useApi'

// Both wait for the provider's first reply, which brings the server's clock. Until then a countdown could be wrong.

/** Up to 100 challenges, latest start first. The recent ones are as fresh as everywhere else on the site. */
export function useChallengeList() {
  const { data, error, reload } = useApi<Challenge[]>('/friends/challenges')
  const { challenges: live } = useChallenges()
  const isNew = (c: Challenge) => !data?.some((old) => old.id === c.id)
  return {
    data: data && live && [...live.filter(isNew), ...data.map((old) => live.find((c) => c.id === old.id) ?? old)],
    error,
    reload,
  }
}

/** One challenge. Null if the student has none with this id, undefined until that is known. */
export function useChallenge(id: string) {
  const { challenges } = useChallenges()
  const live = challenges?.find((c) => c.id === id)
  // One from more than two days ago is only in the long list.
  const { data, error, reload } = useApi<Challenge[]>(live ? null : '/friends/challenges')
  return { data: live ?? (challenges && data && (data.find((c) => c.id === id) ?? null)), error, reload }
}
