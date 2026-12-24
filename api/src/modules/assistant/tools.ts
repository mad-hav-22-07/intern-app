import type Anthropic from '@anthropic-ai/sdk'
import { edition, type Company } from '@shared/contracts/bluebook'
import { roleId, type RoleId } from '@shared/contracts/common'
import type { Competition } from '@shared/contracts/competitions'
import { z } from 'zod'
import { ROLE_MAP } from '@/data/roles'
import { COMPANIES } from '../../../data/bluebook'
import type { Db } from '../../db/client'
import { computedAnswer } from '../bluebook/numbers'
import { onePerCompany, readQuestion } from '../bluebook/question'
import { findEntries, fits } from '../bluebook/search'
import { listOpen } from '../competitions/service'
import { MATERIAL, MATERIAL_KINDS } from './material'

/*
 * Claude reads our data only through these four, so what none of them returns can't leak: nothing
 * about any student, no answer to a mock paper, no hidden test and no solution.
 */

export type Look = {
  /** What the student sees meanwhile. */
  doing: string
  /** At most `room` characters. */
  read: (room: number) => Promise<string>
}

/** As many whole lines as fit, so nothing is cut in the middle of a fact. */
function fit(lines: string[], room: number): string {
  const kept: string[] = []
  let used = 0
  for (const line of lines) {
    used += line.length + 1
    if (used > room) break
    kept.push(line)
  }
  const left = lines.length - kept.length
  return [...kept, ...(left ? [`${left} more left out, because they were too long.`] : [])].join('\n')
}

function tool<T extends z.ZodObject>(
  name: string,
  description: string,
  input: T,
  doing: (input: z.infer<T>) => string,
  read: (input: z.infer<T>, db: Db) => string[] | Promise<string[]>,
) {
  const { $schema: _, ...schema } = z.toJSONSchema(input)
  return {
    definition: { name, description, input_schema: schema as Anthropic.Tool.InputSchema },
    look(given: unknown, db: Db): Look | null {
      const parsed = input.safeParse(given)
      if (!parsed.success) return null
      return { doing: doing(parsed.data), read: async (room) => fit(await read(parsed.data, db), room) }
    },
  }
}

const DEPTS = ['CS', 'EE', 'ME', 'CH', 'CE', 'AE', 'MM', 'BT', 'ED', 'EP', 'NA', 'MA', 'PH', 'CY'] as const
const branch = z.enum(DEPTS).describe('ME is mechanical, CH chemical, CE civil, MM metallurgy, CY chemistry, NA naval')
const season = edition.describe('Leave out to cover all three')

const MAX_ENTRIES = 4
const MAX_NAMED = 20

/** An absent field stays absent, which tells Claude the book doesn't state it. */
const entryLine = (c: Company) =>
  JSON.stringify({
    company: c.name,
    job: c.role,
    role: c.profile,
    season: c.edition,
    slot: c.day,
    stipend: c.stipend,
    fullTimePay: c.ctc,
    location: c.location,
    openTo: c.allBranches ? 'all branches' : c.depts,
    cgpaCutoff: c.cgpaCutoff,
    applied: c.applied,
    shortlisted: c.shortlisted,
    offers: c.offers,
    rounds: c.rounds,
    description: c.jd,
    studentsSaid: c.feedback,
    topicsToPrepare: c.prepareTopics,
  })

const shortName = (c: Company) => c.name.replace(/\s*\(.*?\)\s*/g, ' ').trim()
const inWords = (names: string[]) => new Intl.ListFormat('en-GB').format(names)
const roleName = (role: RoleId) => ROLE_MAP[role].label

const bookSearch = z.object({
  query: z.string().max(200).describe('Company names, or a few words such as "group discussion" or "SQL test"'),
  role: roleId.optional(),
  season: season.optional(),
  branch: branch.optional(),
})
const readingOf = ({ query, role, season, branch }: z.infer<typeof bookSearch>) => {
  const reading = readQuestion({ question: query, profile: role, edition: season })
  return { ...reading, depts: branch ? [branch] : reading.depts }
}

const COUNTING = {
  count: 'Counting the entries in the Blue Book',
  cutoff: 'Working out CGPA cutoffs from the Blue Book',
  stipend: 'Working out stipends from the Blue Book',
  rounds: 'Counting selection rounds in the Blue Book',
}

const when = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })
const competitionLine = (c: Competition) =>
  [
    `${c.title}, by ${c.org} (${c.tag}, on ${c.source})`,
    `${c.timeLabel}: ${when.format(new Date(c.startsAt))} India time`,
    c.team && `Team: ${c.team}`,
    c.prize && `Prize: ${c.prize}`,
    `For: ${c.roles.map(roleName).join(', ')}`,
  ]
    .filter(Boolean)
    .join('. ')

const all = [
  tool(
    'search_blue_book',
    `Finds Blue Book entries, one for each job a company hired interns for in one season: rounds, cutoff, stipend, branches, numbers and what students said. Returns the ${MAX_ENTRIES} closest in full and names the rest. Use it for anything about named companies, and to find companies by what their process has. To compare companies, name them all in one query.`,
    bookSearch,
    (input) => {
      const names = onePerCompany(readingOf(input).named).map(shortName)
      return names.length ? `Reading the ${inWords(names.slice(0, 3))} entries` : 'Searching the Blue Book'
    },
    async (input, db) => {
      const reading = readingOf(input)
      const found = (await findEntries(db, reading, COMPANIES.length)).filter((c) => reading.named.length || fits(c, reading))
      if (!found.length) return ['No entry matches.']
      // One of each company first, so a comparison gets both sides.
      const firsts = onePerCompany(found)
      const ordered = [...firsts, ...found.filter((c) => !firsts.includes(c))]
      const others = ordered.slice(MAX_ENTRIES, MAX_ENTRIES + MAX_NAMED).map((c) => `${shortName(c)}, ${c.role} (${c.edition})`)
      return [
        `${found.length} entries match. The closest ${Math.min(found.length, MAX_ENTRIES)} are below.`,
        ...ordered.slice(0, MAX_ENTRIES).map(entryLine),
        ...(others.length ? [`Also: ${others.join('; ')}`] : []),
      ]
    },
  ),
  tool(
    'blue_book_numbers',
    'Works out a number from every Blue Book entry that fits, and says how many entries it rests on. "count" also names the companies, so use it for questions like "which quant firms take mechanical students". Give `cgpa` to list where that CGPA meets the stated cutoff. For one named company, use search_blue_book instead.',
    z.object({
      about: z.enum(['count', 'cutoff', 'stipend', 'rounds']),
      find: z.enum(['typical', 'highest', 'lowest']).optional().describe('Median and range, or the five at one end. Not for "count".'),
      roles: z.array(roleId).max(7).optional().describe('Two or more are worked out side by side'),
      season: season.optional(),
      branch: branch.optional(),
      cgpa: z.number().min(0).max(10).optional(),
    }),
    ({ about }) => COUNTING[about],
    ({ about, find, roles, season, branch, cgpa }) => {
      const answer = computedAnswer({
        named: [],
        profiles: roles ?? [],
        editions: season ? [season] : [],
        depts: branch ? [branch] : [],
        cgpa: cgpa ?? null,
        metric: about === 'count' ? null : about,
        shape: about === 'count' ? 'count' : (find ?? 'typical'),
        rest: [],
      })
      return answer!.split('\n')
    },
  ),
  tool(
    'upcoming_competitions',
    'Competitions, hackathons and contests listed on this site that are still open, soonest first.',
    z.object({ role: roleId.optional() }),
    () => 'Checking the competitions that are still open',
    async ({ role }, db) => {
      const open = (await listOpen(db)).filter((c) => !role || c.roles.includes(role))
      return open.length ? open.map(competitionLine) : ['None are listed right now.']
    },
  ),
  tool(
    'prep_material',
    `What this site has to prepare with for a role. ${Object.entries(MATERIAL_KINDS).map(([kind, { about }]) => `${kind}: ${about}`).join('. ')}.`,
    z.object({
      kind: z.enum(Object.keys(MATERIAL_KINDS) as [keyof typeof MATERIAL_KINDS]),
      role: roleId,
      topic: z.string().max(60).optional().describe('Keeps what mentions this, such as "graphs" or "valuation"'),
    }),
    ({ kind, role }) => `Looking at our ${MATERIAL_KINDS[kind].name} for ${roleName(role)}`,
    ({ kind, role, topic }) => {
      const lines = MATERIAL[kind](role, topic?.toLowerCase())
      return lines.length ? lines : [`Nothing in our ${MATERIAL_KINDS[kind].name}${topic ? ' on that topic' : ''} for this role.`]
    },
  ),
]

export const TOOLS = all.map((one) => one.definition)

export function lookUp(db: Db, name: string, input: unknown): Look | null {
  return all.find((one) => one.definition.name === name)?.look(input, db) ?? null
}
