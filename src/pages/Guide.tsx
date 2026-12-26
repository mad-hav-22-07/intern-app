import { Link } from 'react-router-dom'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { startTour } from '@/components/tour/tour'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { useHasClaude } from '@/hooks/useHasClaude'

type Part = { to: string; name: string; line: string }

/** One line each. When a page changes, check that its line here and in `components/tour/steps.ts` still holds. */
const EVERY_DAY: Part[] = [
  { to: '/', name: 'Home', line: 'Today’s question, where you left off and what is due soon' },
  { to: '/daily', name: 'Today’s question', line: 'One a day for your role, the same for everyone preparing for it' },
]
const prepare = (hasClaude: boolean): Part[] => [
  { to: '/material', name: 'Study material', line: 'What to study, by topic, with how far you’ve got' },
  { to: '/practice', name: 'Practice', line: `Code and SQL that we check, and cases with ${hasClaude ? 'AI feedback' : 'a worked solution'}` },
  { to: '/questions', name: 'Question bank', line: 'Questions on other sites, by topic, to tick once solved' },
  { to: '/mock-exam', name: 'Mock exams', line: 'Timed papers and coding rounds, alone or against a friend' },
  ...(INTERVIEWS_OPEN
    ? [{ to: '/mock-interview', name: 'Mock interviews', line: hasClaude ? 'An AI interviewer asks, follows up and reviews your answers' : 'Rounds of questions to answer in writing, against the clock' }]
    : []),
  { to: '/attempts', name: 'My attempts', line: 'Papers you finished: the questions and your answers' },
]
const companies = (hasClaude: boolean): Part[] => [
  { to: '/blue-book', name: 'Blue Book', line: 'How companies hired here: rounds, cutoffs and stipends' },
  { to: '/competitions', name: 'Competitions', line: 'Contests you can still enter, and a calendar of yours' },
  { to: '/assistant', name: 'Assistant', line: hasClaude ? 'Answers your questions from this site’s own data' : 'Will answer your questions. It isn’t switched on yet' },
]
const PEOPLE: Part[] = [
  { to: '/forum', name: 'Forum', line: 'Questions and interview write-ups, by name or anonymous' },
  { to: '/friends', name: 'Friends', line: 'Streaks, a leaderboard and mock exam challenges' },
]
const YOU: Part[] = [{ to: '/profile', name: 'Profile and settings', line: 'Your roles, daily goal, streak and notifications, and a light or dark site' }]
const ADMIN: Part = { to: '/admin', name: 'Admin', line: 'Reported posts, competitions, people and the server' }

function Group({ title, parts }: { title: string; parts: Part[] }) {
  return (
    <section>
      <h2 className="border-b border-line pb-2 text-base font-semibold">{title}</h2>
      <ul className="divide-y divide-line-soft">
        {parts.map(({ to, name, line }) => (
          <li key={to}>
            <Link to={to} className="group block py-1.5 outline-offset-[-2px]">
              <span className="block text-sm font-medium group-hover:underline">{name}</span>
              <span className="block text-xs text-muted">{line}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Guide() {
  const { isAdmin } = useApp()
  const { role } = useRole()
  const hasClaude = useHasClaude()

  return (
    <>
      <PageHeader
        title="Site guide"
        sub="Every part of the site and what it is for."
        actions={<Button onClick={startTour}>Take the tour</Button>}
      />
      <div className="grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Group title="Every day" parts={EVERY_DAY} />
          <Group title={role ? `Prepare, for ${role.label}` : 'Prepare'} parts={prepare(hasClaude)} />
        </div>
        <div className="space-y-6">
          <Group title="Companies and Assistant" parts={companies(hasClaude)} />
          <Group title="People" parts={PEOPLE} />
          <Group title="Your account" parts={isAdmin ? [...YOU, ADMIN] : YOU} />
        </div>
      </div>
    </>
  )
}
