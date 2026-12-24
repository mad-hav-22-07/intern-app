import { QUESTION_BANK } from './questionBank'
import { PROBSTAT_TRACKS } from './probstat'
import { NEETCODE_TRACKS } from './neetcode'

// We link to material and never copy it, so a book you have to buy is a numbered grid. Item ids are what
// students' ticks refer to, so they never change.

export type LinkKind = 'official' | 'buy' | 'free' | 'borrow' | 'practice'

export type SourceLink = {
  label: string
  url: string
  kind: LinkKind
  note?: string
}

export type ItemDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Deadly'

export type TrackItem = {
  id: string
  /** What goes in the cell or the row number: "7", "L14". */
  label: string
  /** Only where we are allowed to show one. */
  title?: string
  url?: string
  /** The source's own label, where it gives one. */
  difficulty?: ItemDifficulty
  topic?: string
}

export type TrackGroup = {
  id: string
  title: string
  note?: string
  /** `list` shows titles and links; `grid` shows numbered cells only. */
  layout: 'list' | 'grid'
  items: TrackItem[]
}

export type TrackKind = 'book' | 'notes' | 'platform' | 'drill'

export type StudyTrack = {
  id: string
  title: string
  by?: string
  kind: TrackKind
  /** One or two sentences on what it is and when to use it. */
  blurb: string
  /** Roughly how long it takes. The dashboard shows it too. */
  effort?: string
  links: SourceLink[]
  groups: TrackGroup[]
}

/** Brainstellar's numbers say which of its four levels a puzzle is in. */
const bsNumber = (id: string) => Number(id.replace('bs-', ''))

const bsBand = (lo: number, hi: number, tier: ItemDifficulty): TrackItem[] =>
  QUESTION_BANK.filter((b) => b.source === 'Brainstellar')
    .filter((b) => bsNumber(b.id) >= lo && bsNumber(b.id) <= hi)
    .sort((a, b) => bsNumber(a.id) - bsNumber(b.id))
    .map((b) => ({
      id: b.id,
      label: String(bsNumber(b.id)),
      title: b.title,
      url: b.url,
      difficulty: tier,
      topic: b.topics[0],
    }))

const brainstellar: StudyTrack = {
  id: 'brainstellar',
  title: 'Brainstellar',
  by: 'brainstellar.com',
  kind: 'platform',
  blurb:
    '101 free probability and logic puzzles, in four levels. Each one has a written solution on the site.',
  effort: 'ongoing',
  links: [
    { label: 'All puzzles', url: 'https://brainstellar.com/', kind: 'official' },
    { label: 'Easy album', url: 'https://brainstellar.com/puzzles/easy', kind: 'official' },
  ],
  groups: [
    { id: 'bs-easy', title: 'Easy', layout: 'list', items: bsBand(1, 99, 'Easy'), note: 'Short enough to do in one sitting.' },
    { id: 'bs-medium', title: 'Medium', layout: 'list', items: bsBand(100, 199, 'Medium') },
    { id: 'bs-hard', title: 'Hard', layout: 'list', items: bsBand(200, 999, 'Hard') },
    { id: 'bs-deadly', title: 'Deadly', layout: 'list', items: bsBand(1000, 1999, 'Deadly'), note: 'Harder than an interview. You can skip these.' },
  ],
}

const grid = (prefix: string, from: number, to: number): TrackItem[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    id: `${prefix}-${from + i}`,
    label: String(from + i),
  }))

const heardOnTheStreet: StudyTrack = {
  id: 'hots',
  title: 'Heard on the Street',
  by: 'Timothy Falcon Crack',
  kind: 'book',
  blurb:
    'Questions from Wall Street interviews, in four chapters: quantitative and logic, derivatives, other financial economics, and statistics.',
  effort: '4-6 weeks',
  links: [
    { label: 'Buy (current edition)', url: 'https://www.amazon.com/dp/1991155484', kind: 'buy', note: 'The author sells it only through Amazon.' },
    { label: 'Author page', url: 'https://www.goodreads.com/author/show/33691.Timothy_Falcon_Crack', kind: 'official' },
  ],
  groups: [
    {
      id: 'hots-quant',
      title: 'Quantitative questions',
      note: 'Numbered as in the book. Editions differ, so leave the last numbers unticked if your copy stops earlier.',
      layout: 'grid',
      items: grid('hots-q', 1, 239),
    },
  ],
}

const mosteller: StudyTrack = {
  id: 'mosteller',
  title: 'Fifty Challenging Problems in Probability',
  by: 'Frederick Mosteller',
  kind: 'book',
  blurb:
    'Eighty pages of short probability problems with full solutions. They get harder as you go.',
  effort: '3 weeks',
  links: [
    { label: 'Buy (Dover)', url: 'https://store.doverpublications.com/products/9780486653556', kind: 'buy' },
    { label: 'Borrow (Internet Archive)', url: 'https://archive.org/details/fiftychallenging0000fred', kind: 'borrow', note: 'Free one-hour loans with an Archive account.' },
  ],
  groups: [
    { id: 'mos-all', title: 'Problems 1 to 56', note: 'The title says fifty, but the book has 56.', layout: 'grid', items: grid('mos', 1, 56) },
  ],
}

const OCW = 'https://ocw.mit.edu/courses/res-6-012-introduction-to-probability-spring-2018/pages'
const PART = {
  i: `${OCW}/part-i-the-fundamentals/`,
  ii: `${OCW}/part-ii-inference-limit-theorems/`,
  iii: `${OCW}/part-iii-random-processes/`,
}

/** Lectures have no page of their own, so each one links to its part of the course. */
const lectures = (part: keyof typeof PART, from: number, titles: string[]): TrackItem[] =>
  titles.map((title, i) => ({
    id: `mit-l${from + i}`,
    label: `L${from + i}`,
    title,
    url: PART[part],
  }))

const DIFFICULTY_ORDER: ItemDifficulty[] = ['Easy', 'Medium', 'Hard', 'Deadly']

/** The difficulties a track uses, easiest first. */
export function trackDifficulties(t: StudyTrack): ItemDifficulty[] {
  const seen = new Set(t.groups.flatMap((g) => g.items.map((i) => i.difficulty).filter(Boolean)))
  return DIFFICULTY_ORDER.filter((d) => seen.has(d))
}

const mitProbability: StudyTrack = {
  id: 'mit-prob',
  title: 'Introduction to Probability',
  by: 'Bertsekas & Tsitsiklis · MIT 6.041 / RES.6-012',
  kind: 'notes',
  blurb:
    'The MIT course behind the Bertsekas and Tsitsiklis textbook, free with a video for every lecture. Come here when a puzzle needs theory you don’t have yet.',
  effort: '10-12 weeks',
  links: [
    { label: 'Course home (OCW)', url: 'https://ocw.mit.edu/courses/res-6-012-introduction-to-probability-spring-2018/', kind: 'free' },
    {
      label: 'Summary notes (PDF, 77pp)',
      url: 'https://ocw.mit.edu/courses/res-6-012-introduction-to-probability-spring-2018/d973b10c2587781f86ca4f2aff49098f_MITRES_6_012S18_Textbook.pdf',
      kind: 'free',
      note: 'Bertsekas & Tsitsiklis’ own condensed summary of the textbook. Print it.',
    },
    {
      label: '6.041SC with problem sets & exams',
      url: 'https://ocw.mit.edu/courses/6-041sc-probabilistic-systems-analysis-and-applied-probability-fall-2013/',
      kind: 'free',
      note: 'The older run of the same course, which published its psets and solutions.',
    },
  ],
  groups: [
    {
      id: 'mit-part-i',
      title: 'Part I: the fundamentals',
      layout: 'list',
      items: lectures('i', 1, [
        'Probability Models and Axioms',
        "Conditioning and Bayes' Rule",
        'Independence',
        'Counting',
        'Discrete Random Variables I',
        'Discrete Random Variables II',
        'Discrete Random Variables III',
        'Continuous Random Variables I',
        'Continuous Random Variables II',
        'Continuous Random Variables III',
        'Derived Distributions',
        'Sums of Independent R.V.s; Covariance and Correlation',
        'Conditional Expectation & Variance; Sums of a Random Number of R.V.s',
      ]),
    },
    {
      id: 'mit-part-ii',
      title: 'Part II: inference and limit theorems',
      layout: 'list',
      items: lectures('ii', 14, [
        'Introduction to Bayesian Inference',
        'Linear Models with Normal Noise',
        'Least Mean Squares (LMS) Estimation',
        'Linear Least Mean Squares (LLMS) Estimation',
        'Inequalities, Convergence, and the Weak Law of Large Numbers',
        'The Central Limit Theorem',
        'An Introduction to Classical Statistics',
      ]),
    },
    {
      id: 'mit-part-iii',
      title: 'Part III: random processes',
      layout: 'list',
      items: lectures('iii', 21, [
        'The Bernoulli Process',
        'The Poisson Process I',
        'The Poisson Process II',
        'Finite-State Markov Chains',
        'Steady-State Behavior of Markov Chains',
        'Absorption Probabilities and Expected Time to Absorption',
      ]),
    },
  ],
}

const puzzledQuant: StudyTrack = {
  id: 'puzzledquant',
  title: 'PuzzledQuant',
  by: 'puzzledquant.com',
  kind: 'platform',
  blurb:
    'Interview puzzles tagged with the firm that asked them. Start it after Brainstellar.',
  effort: 'ongoing',
  links: [
    { label: 'PuzzledQuant', url: 'https://www.puzzledquant.com/', kind: 'official' },
    { label: 'Free weekly puzzle (Substack)', url: 'https://puzzledquant.substack.com/', kind: 'free' },
  ],
  groups: [
    { id: 'pq-first50', title: 'First 50 solved', note: 'Tick one for each puzzle you solve on the site. The numbers are a count, not the site’s own.', layout: 'grid', items: grid('pq', 1, 50) },
  ],
}

const mentalMath: StudyTrack = {
  id: 'mental-math',
  title: 'Mental Maths: 80 in 8',
  by: 'Optiver-style arithmetic test',
  kind: 'drill',
  blurb:
    '80 sums in 8 minutes without a calculator. Optiver uses it as a first round, and so do other trading firms. Ten minutes a day is how people get fast enough.',
  effort: '10 min a day',
  links: [
    { label: '80in8 trainer', url: 'https://80in8.netlify.app/', kind: 'practice' },
    { label: 'Zetamac (classic drill)', url: 'https://arithmetic.zetamac.com/', kind: 'practice', note: 'Leave the settings alone. The scores people quote are for the defaults, 120 seconds.' },
    { label: 'What the test is', url: 'https://quantprep.io/mental_math_optiver_intro', kind: 'free' },
  ],
  groups: [
    {
      id: 'mm-sessions',
      title: '30 sessions',
      note: 'One tick per timed session. The scoring people quote is +1 for a right answer, -2 for a wrong one and a pass around 56, but firms change it.',
      layout: 'grid',
      items: grid('mm', 1, 30),
    },
  ],
}

/** Theory, then problem books, puzzles and drills. The SDE lists come last. */
export const STUDY_TRACKS: StudyTrack[] = [
  mitProbability,
  ...PROBSTAT_TRACKS,
  mosteller,
  heardOnTheStreet,
  brainstellar,
  puzzledQuant,
  mentalMath,
  ...NEETCODE_TRACKS,
]

export const TRACK_MAP: Record<string, StudyTrack> = Object.fromEntries(
  STUDY_TRACKS.map((t) => [t.id, t]),
)

export const trackItemIds = (t: StudyTrack) => t.groups.flatMap((g) => g.items.map((i) => i.id))

export const KIND_WORD: Record<TrackKind, string> = {
  book: 'Book',
  notes: 'Course notes',
  platform: 'Platform',
  drill: 'Drill',
}

export const LINK_WORD: Record<LinkKind, string> = {
  official: 'Official',
  buy: 'Buy',
  free: 'Free',
  borrow: 'Borrow',
  practice: 'Practice',
}
