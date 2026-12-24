import type { BlueBookEdition, Company } from '@shared/contracts/bluebook'
import type { RoleId } from '@shared/contracts/common'
import { COMPANIES } from '../../../data/bluebook'

export type Metric = 'cutoff' | 'stipend' | 'rounds'
export type Shape = 'list' | 'count' | 'typical' | 'highest' | 'lowest'

/** What a question asks for, as far as fixed rules can tell. */
export type Reading = {
  /** Entries of the companies it names. */
  named: Company[]
  profiles: RoleId[]
  editions: BlueBookEdition[]
  depts: string[]
  /** The student's own CGPA, as in "my cgpa is 7.2". */
  cgpa: number | null
  metric: Metric | null
  shape: Shape | null
  /** What none of the above explains. Empty means the question is fully understood. */
  rest: string[]
}

const PROFILES: [RoleId, RegExp][] = [
  ['quant', /\b(quants?|quantitative|trading|traders?|hfts?|high frequency|prop (shops?|firms?))\b/g],
  ['sde', /\b(sdes?|swe|software|developers?|coding)\b/g],
  ['consult', /\b(consulting|consultants?|consultancy)\b/g],
  ['finance', /\b(finance|financial|banks?|banking)\b/g],
  ['aiml', /\b(ai|ml|aiml|machine learning|data scien(ce|tists?)|analytics)\b/g],
  ['fmcg', /\b(fmcg|consumer goods)\b/g],
  ['core', /\bcore\b/g],
]

const EDITIONS: [BlueBookEdition, RegExp][] = [
  ['IDDD 2026-27', /\b(iddd|dual degrees?|(20)?26-(20)?27)\b/g],
  ['2025-26', /\b(20)?25-(20)?26\b/g],
  ['2024-25', /\b(20)?24-(20)?25\b/g],
]

// Words that are also ordinary English only count when "students" or "branch" follows.
const PEOPLE = '(?= (students?|branch|department|majors?|guys|people)\\b)'
const DEPTS: [string, RegExp][] = [
  // No entry lists this as a department, so only the ones open to all branches match.
  ['every branch', /\b(all|any|every) (branch(es)?|departments?)\b/g],
  ['CS', /\b(cse?|computer science)\b/g],
  ['EE', /\b(ee|ece|electrical)\b/g],
  ['ME', new RegExp(`\\b(mech|mechanical|me${PEOPLE})\\b`, 'g')],
  ['CH', /\b(chem|chemical)\b/g],
  ['CE', /\b(ce|civil)\b/g],
  ['AE', /\b(ae|aero|aerospace)\b/g],
  ['MM', new RegExp(`\\b(mme|metallurg\\w*|materials science|meta${PEOPLE})\\b`, 'g')],
  ['BT', /\b(bt|biotech\w*|biological)\b/g],
  ['ED', /\bengineering design\b/g],
  ['EP', /\b(ep|engineering physics)\b/g],
  ['NA', /\b(naval|ocean engineering)\b/g],
  ['MA', new RegExp(`\\b(maths?|mathematics)${PEOPLE}`, 'g')],
  ['PH', new RegExp(`\\bphysics${PEOPLE}`, 'g')],
  ['CY', new RegExp(`\\bchemistry${PEOPLE}`, 'g')],
]

const METRICS: [Metric, RegExp][] = [
  ['cutoff', /\b(cgpas?|gpa|cg|cut ?-?offs?)\b/g],
  ['stipend', /\b(stipends?|pays?|paying|paid|salary|salaries|compensation)\b/g],
  ['rounds', /\b((interview|selection) )?(rounds?|stages?)\b/g],
]

const SHAPES: [Shape, RegExp][] = [
  ['highest', /\b(highest|maximum|max|most|top|best)\b/g],
  ['lowest', /\b(lowest|minimum|min|least)\b/g],
  ['typical', /\b(median|average|avg|mean|typical|typically|usual|usually)\b/g],
  ['count', /\b(how many|number of)\b/g],
  ['list', /\b(which|list|where|companies|company|firms?|roles?|internships?)\b/g],
]

const FILLER = new Set(
  `a about all am an and any apply applying are as ask asked asks at be branch branches by came can come compare
  compared could department do does engineer engineering engineers entries expect for from get give gives go
  guys had has have hire hires hiring how i if in intern interns is it its majors many me month
  monthly much my need needed of on open or people realistically required requirement sit should student
  students take takes than that the their there they this to versus vs want what when where who whom
  will with would you your`.split(/\s+/),
)

/** Said about every entry, so searching for them only adds noise. */
const EVERYWHERE = new Set(
  'interview interviews process experience prepare preparation prep question questions good'.split(' '),
)

/** Short names students use, and spellings that differ between editions. */
const SHORT_NAMES: [RegExp, string][] = [
  [/\bjp ?m(organ)?(c|chase| chase)?\b/g, 'jp morgan'],
  [/\b(d e|de) ?shaw\b/g, 'de shaw'],
  [/\bbcg\b/g, 'boston consulting'],
  [/\bamex\b/g, 'american express'],
  [/\bhul\b/g, 'hindustan unilever'],
  [/\b(p ?and ?g|pg|png)\b/g, 'procter'],
  [/\bjlr\b/g, 'jaguar'],
  [/\b(western digital|wd)\b/g, 'wd'],
  [/\b(drl|dr reddy ?s?)\b/g, 'dr reddy'],
  [/\bqrt\b/g, 'qube'],
  [/\bwbd\b/g, 'warner'],
  [/\bmsft\b/g, 'microsoft'],
]

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/c\+\+/g, 'cpp')
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/(\d)[–-](?=\d)/g, '$1-')
    .replace(/[^a-z0-9.-]+|\.(?!\d)|(?<!\d)-|-(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const withFullNames = (s: string) => SHORT_NAMES.reduce((t, [short, full]) => t.replace(short, full), plain(s))

// First words shared with other firms or with everyday English need the second word too.
const NEEDS_TWO_WORDS = new Set(
  'american applied boston de dr hindustan jane jp morgan quantitative tech tower wells'.split(' '),
)

/** The word or two that identify a company: "Graviton Research Capital" is "graviton". */
function keyOf(name: string): string {
  const words = withFullNames(name.replace(/\(.*?\)/g, ' ')).split(' ')
  return words.slice(0, NEEDS_TWO_WORDS.has(words[0]) ? 2 : 1).join(' ')
}

const BY_KEY = new Map<string, Company[]>()
for (const c of COMPANIES) BY_KEY.set(keyOf(c.name), [...(BY_KEY.get(keyOf(c.name)) ?? []), c])

/** The first entry of each company, however its name is spelled. */
export const onePerCompany = (entries: Company[]) =>
  entries.filter((c, i) => entries.findIndex((other) => keyOf(other.name) === keyOf(c.name)) === i)

/** One letter missing, added or wrong. */
function isTypoOf(typed: string, word: string): boolean {
  if (Math.abs(typed.length - word.length) > 1) return false
  let i = 0
  while (i < typed.length && typed[i] === word[i]) i++
  const [a, b] = [typed.slice(i), word.slice(i)]
  return a.slice(1) === b || a === b.slice(1) || a.slice(1) === b.slice(1)
}

const MIN_TYPO_LENGTH = 6

type Question = { question: string; profile?: RoleId; edition?: BlueBookEdition }

export function readQuestion({ question, profile, edition }: Question): Reading {
  let text = ` ${withFullNames(question)} `
  /** Records which rules match, and removes the matching words so nothing is read twice. */
  const take = <T>(rules: [T, RegExp][]): T[] =>
    rules
      .filter(([, pattern]) => {
        const before = text
        text = text.replace(pattern, ' ')
        return text !== before
      })
      .map(([value]) => value)

  const keys = [...BY_KEY.keys()].filter((key) => text.includes(` ${key} `))
  const typed = text.trim().split(' ').filter((w) => w.length >= MIN_TYPO_LENGTH)
  for (const key of BY_KEY.keys()) {
    const typo = !keys.includes(key) && key.length >= MIN_TYPO_LENGTH && typed.find((w) => isTypoOf(w, key))
    if (typo) {
      keys.push(key)
      text = text.replace(` ${typo} `, ' ')
    }
  }
  for (const key of keys) text = text.replaceAll(` ${key} `, '  ')

  const cgpa = /\b(?:cgpa|cg|gpa)\D{0,12}?(\d(?:\.\d+)?)\b|\b(\d(?:\.\d+)?) (?:cgpa|cg|gpa)\b/.exec(text)
  if (cgpa) text = text.replace(cgpa[0], ' cgpa ')

  const profiles = take(PROFILES)
  const editions = take(EDITIONS)
  const depts = take(DEPTS)
  const metric = take(METRICS)[0] ?? null
  const shape = take(SHAPES)[0] ?? null

  return {
    named: keys.flatMap((key) => BY_KEY.get(key)!),
    profiles: profiles.length || !profile ? profiles : [profile],
    editions: editions.length || !edition ? editions : [edition],
    depts,
    cgpa: cgpa ? Number(cgpa[1] ?? cgpa[2]) : null,
    metric,
    shape,
    rest: [...new Set(text.split(' ').filter((w) => w && !FILLER.has(w)))],
  }
}

/** The words worth searching the entries for. */
export const searchWords = (reading: Reading) =>
  reading.rest.filter((w) => !EVERYWHERE.has(w) && /^[a-z0-9]+$/.test(w))
