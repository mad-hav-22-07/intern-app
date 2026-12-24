import { BackLink } from '@/components/ui/Page'

/** A challenge is reached from Friends, and every other paper from Mock exams. */
export function BackToList({ inChallenge }: { inChallenge: boolean }) {
  return inChallenge ? <BackLink to="/friends?tab=challenges">Challenges</BackLink> : <BackLink to="/mock-exam">Mock exams</BackLink>
}
