import { z } from 'zod'
import { isoTime, roleId, typedText } from './common'

export const COMPETITION_SOURCES = [
  'Unstop',
  'Codeforces',
  'LeetCode',
  'CodeChef',
  'Insti Mail',
  'Devfolio',
  'Kaggle',
  'LinkedIn',
  'Official site',
] as const
export const COMPETITION_TAGS = ['Contest', 'Case Comp', 'Hackathon', 'Quiz', 'Workshop'] as const

const httpsUrl = z.url({ protocol: /^https$/ })

export const competitionInput = z.object({
  title: typedText.min(3).max(140),
  org: typedText.min(2).max(80),
  source: z.enum(COMPETITION_SOURCES),
  roles: z.array(roleId).min(1),
  /** When it starts, or when the deadline falls. */
  startsAt: isoTime,
  durationMins: z.number().int().positive().nullable(),
  /** What the date means, such as "Registration closes". */
  timeLabel: typedText.min(2).max(60),
  prize: typedText.max(80).nullable(),
  team: typedText.max(40).nullable(),
  tag: z.enum(COMPETITION_TAGS),
  /** The official page. Required, so every listing can be checked. */
  url: httpsUrl,
})
export type CompetitionInput = z.infer<typeof competitionInput>

export const competitionEdit = competitionInput.partial()

export const competition = competitionInput.extend({ id: z.string() })
export type Competition = z.infer<typeof competition>
