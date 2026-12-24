import type { Round } from '@/data/interviews'
import { PROJECT_QUESTIONS, type ProjectGroup, type ProjectQuestion } from '@/data/projectQuestions'
import type { RoleId } from '@/data/roles'

export type ProjectRound = Omit<Round, 'script'> & { script: ProjectQuestion[] }

export const PROJECT_ROUND = {
  id: 'projects',
  label: 'Your projects',
  desc: 'Pick a project from your resume. Four questions on it and one on teamwork or motivation, each with a harder follow-up. Different ones each time.',
  minutes: 30,
}

/** The two questions that depend on the role. Each comes from any of its groups. */
const FOR_ROLE: Record<RoleId, [ProjectGroup[], ProjectGroup[]]> = {
  sde: [['software'], ['software']],
  quant: [['data'], ['software', 'research']],
  consult: [['any'], ['data']],
  finance: [['any'], ['data']],
  aiml: [['ml'], ['ml', 'data', 'research']],
  fmcg: [['any'], ['data']],
  core: [['hardware'], ['hardware', 'research']],
}

export const slotsFor = (role: RoleId): ProjectGroup[][] => [['any'], ['any'], ...FOR_ROLE[role], ['people']]

/** Prefers a question the student hasn't been asked, until there are none left. */
function pick(groups: ProjectGroup[], script: ProjectQuestion[], asked: ProjectQuestion[]) {
  const others = groups.flatMap((g) => PROJECT_QUESTIONS[g]).filter((q) => !script.includes(q))
  const fresh = others.filter((q) => !asked.includes(q))
  const from = fresh.length ? fresh : others
  return from[Math.floor(Math.random() * from.length)]
}

export function drawProjectRound(role: RoleId, asked: ProjectQuestion[]): ProjectRound {
  const script: ProjectQuestion[] = []
  for (const groups of slotsFor(role)) script.push(pick(groups, script, asked))
  return { ...PROJECT_ROUND, script }
}

/** The same round, with the question at `at` replaced by another from the same groups. */
export function swapQuestion(round: ProjectRound, role: RoleId, at: number, asked: ProjectQuestion[]): ProjectRound {
  const other = pick(slotsFor(role)[at], round.script, asked)
  return { ...round, script: round.script.map((q, i) => (i === at ? other : q)) }
}
