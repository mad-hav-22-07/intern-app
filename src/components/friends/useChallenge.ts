import type { Challenge } from '@shared/contracts/friends'
import { useChallenges } from '@/context/ChallengesContext'
import { useApi } from './useApi'

const DAY_MS = 86_400_000

/** For the full list. Both hooks also wait for the provider's first reply: without the server's clock a countdown could be wrong. */
function useFullList(isNeeded: boolean) {
  const list = useApi<Challenge[]>(isNeeded ? '/friends/challenges' : null)
  const { error, refresh } = useChallenges()
  return {
    data: list.data,
    error: list.error ?? error,
    reload: async () => void (await Promise.all([list.reload(), refresh()])),
  }
}

/** Up to 100 challenges, latest start first. The recent ones are as fresh as everywhere else on the site. */
export function useChallengeList() {
  const { data, error, reload } = useFullList(true)
  const { challenges: live, offset } = useChallenges()
  const isNew = (c: Challenge) => !data?.some((old) => old.id === c.id)
  // The timer's reply has everything from the last two days, so one of those that it lacks was withdrawn.
  const isRecent = (c: Challenge) => Date.parse(c.closesAt) > Date.now() + offset - DAY_MS
  const latest = (old: Challenge) => live!.find((c) => c.id === old.id) ?? (isRecent(old) ? [] : old)
  return {
    data: data && live && [...live.filter(isNew), ...data.flatMap(latest)],
    error,
    reload,
  }
}

/** One challenge. Null if the student has none with this id, undefined until that is known. */
export function useChallenge(id: string) {
  const { challenges } = useChallenges()
  const live = challenges?.find((c) => c.id === id)
  // One from more than two days ago is only in the long list.
  const { data, error, reload } = useFullList(!live)
  return { data: live ?? (challenges && data && (data.find((c) => c.id === id) ?? null)), error, reload }
}
