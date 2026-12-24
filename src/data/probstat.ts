import type { StudyTrack, TrackItem } from './quant'

// Harvard blocks scripts, so check the Stat 110 links in a browser.

const s110Grid = (prefix: string, from: number, to: number): TrackItem[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    id: `${prefix}-${from + i}`,
    label: String(from + i),
  }))

const STAT110_YT = 'https://www.youtube.com/playlist?list=PL2SOU6wwxB0uwwH80KTQ6ht66KWxbzTIo'

/** Harvard's own descriptions. The lectures have no page each, so they all link to the playlist. */
const s110Lectures: TrackItem[] = [
  'Sample spaces, naive definition of probability, counting, sampling',
  'Bose-Einstein, story proofs, Vandermonde identity, axioms of probability',
  'Birthday problem, properties of probability, inclusion-exclusion, matching problem',
  "Independence, Newton-Pepys, conditional probability, Bayes' rule",
  'Law of total probability, conditional probability examples, conditional independence',
  "Monty Hall problem, Simpson's paradox",
  "Gambler's ruin, first step analysis, random variables, Bernoulli, Binomial",
  'Random variables, CDFs, PMFs, Hypergeometric',
  'Independence, Geometric, expected values, indicator r.v.s, linearity, symmetry, fundamental bridge',
  'Linearity, Putnam problem, Negative Binomial, St. Petersburg paradox',
  'Sympathetic magic, Poisson distribution, Poisson approximation',
  'Discrete vs. continuous, PDFs, variance, standard deviation, Uniform, universality',
  'Standard Normal, Normal normalizing constant',
  'Normal distribution, standardization, LOTUS',
  'Midterm review, extra examples',
  'Exponential distribution, memoryless property',
  "Moment generating functions (MGFs), hybrid Bayes' rule, Laplace's rule of succession",
  'MGFs to get moments of Expo and Normal, sums of Poissons, joint distributions',
  'Joint, conditional, and marginal distributions, 2-D LOTUS, chicken-egg',
  'Expected distance between Normals, Multinomial, Cauchy',
  'Covariance, correlation, variance of a sum, variance of Hypergeometric',
  'Transformations, LogNormal, convolutions, the probabilistic method',
  "Beta distribution, Bayes' billiards, finance preview and examples",
  'Gamma distribution, Poisson processes',
  'Beta-Gamma (bank-post office), order statistics, conditional expectation, two envelope paradox',
  'Two envelope paradox (cont.), conditional expectation (cont.), waiting for HT vs. waiting for HH',
  "Conditional expectation (cont.), taking out what's known, Adam's law, Eve's law",
  'Sum of a random number of random variables, inequalities (Cauchy-Schwarz, Jensen, Markov, Chebyshev)',
  'Law of large numbers, central limit theorem',
  'Chi-Square, Student-t, Multivariate Normal',
  'Markov chains, transition matrix, stationary distribution',
  'Markov chains (cont.), irreducibility, reversibility, random walk on an undirected network',
  'Markov chains (cont.), Google PageRank as a Markov chain',
  'A look ahead',
].map((title, i) => ({
  id: `s110-l${i + 1}`,
  label: `L${i + 1}`,
  title,
  url: STAT110_YT,
}))

const S110_FILES = 'https://stat110.hsites.harvard.edu/sites/g/files/omnuum10111/files/stat110/files'
const s110Practice: TrackItem[] = Array.from({ length: 11 }, (_, i) => ({
  id: `s110-sp${i + 1}`,
  label: `Set ${i + 1}`,
  title: `Strategic Practice and Homework ${i + 1}`,
  url: `${S110_FILES}/strategic_practice_and_homework_${i + 1}.pdf`,
}))

const stat110: StudyTrack = {
  id: 'stat110',
  title: 'Statistics 110: Probability',
  by: 'Joe Blitzstein · Harvard',
  kind: 'notes',
  blurb:
    'The Harvard course behind the Blitzstein and Hwang textbook, with free lecture videos and practice sets.',
  effort: '10-12 weeks',
  links: [
    { label: 'Course home', url: 'https://stat110.hsites.harvard.edu/', kind: 'official' },
    { label: 'Full lecture playlist (YouTube)', url: STAT110_YT, kind: 'free' },
    {
      label: 'Stat110x on edX',
      url: 'https://www.edx.org/learn/probability/harvard-university-introduction-to-probability',
      kind: 'free',
      note: 'The same material at your own pace, with animations.',
    },
    {
      label: "Solutions to book exercises marked 's'",
      url: `${S110_FILES}/selected_solutions_blitzstein_hwang_probability.pdf`,
      kind: 'free',
    },
  ],
  groups: [
    { id: 's110-lectures', title: '34 lectures', layout: 'list', items: s110Lectures },
    {
      id: 's110-practice',
      title: 'Practice and homework',
      note: 'Each PDF has practice problems by concept and a homework set, both with solutions.',
      layout: 'list',
      items: s110Practice,
    },
  ],
}

const blitzsteinHwang: StudyTrack = {
  id: 'blitzstein-hwang',
  title: 'Introduction to Probability',
  by: 'Joseph K. Blitzstein & Jessica Hwang',
  kind: 'book',
  blurb:
    'The Stat 110 textbook. It explains why a result is true before it calculates. The authors give away the full 2nd edition.',
  effort: '10-12 weeks',
  links: [
    {
      label: 'Free full text, 2nd edition (Google Drive)',
      url: 'http://probabilitybook.net',
      kind: 'free',
      note: 'The Stat 110 site links to this copy.',
    },
    {
      label: 'Publisher page (Routledge / CRC Press)',
      url: 'https://www.routledge.com/Introduction-to-Probability-Second-Edition/Blitzstein-Hwang/p/book/9781138369917',
      kind: 'official',
    },
    {
      label: "Solutions to exercises marked 's'",
      url: `${S110_FILES}/selected_solutions_blitzstein_hwang_probability.pdf`,
      kind: 'free',
    },
  ],
  groups: [
    {
      id: 'bh-chapters',
      title: 'Chapters 1 to 13',
      note: 'Numbered as in the 2nd edition. An older copy may differ.',
      layout: 'grid',
      items: s110Grid('bh-ch', 1, 13),
    },
  ],
}

const ross: StudyTrack = {
  id: 'ross-fcp',
  title: 'A First Course in Probability',
  by: 'Sheldon Ross',
  kind: 'book',
  blurb:
    'The other common undergraduate textbook, with more calculation than Blitzstein and Hwang. Good for practising counting and conditional probability.',
  effort: '8-10 weeks',
  links: [
    { label: 'Buy (Pearson, 10th ed.)', url: 'https://www.pearson.com/en-us/subject-catalog/p/Ross-First-Course-in-Probability-A-10th-Edition/P200000006334', kind: 'buy' },
    { label: 'Buy (Amazon, 10th ed.)', url: 'https://www.amazon.com/First-Course-Probability-10th/dp/0134753119', kind: 'buy' },
  ],
  groups: [
    { id: 'ross-chapters', title: 'Chapters 1 to 10', note: 'Numbered as in the 10th edition. An older copy may differ.', layout: 'grid', items: s110Grid('ross-ch', 1, 10) },
  ],
}

const wasserman: StudyTrack = {
  id: 'wasserman-aos',
  title: 'All of Statistics',
  by: 'Larry Wasserman',
  kind: 'book',
  blurb:
    'Probability and inference in one dense book. Read it after Stat 110 or Ross, for estimation, hypothesis tests, regression and the bootstrap.',
  effort: '10-12 weeks',
  links: [
    { label: 'Buy (Springer)', url: 'https://link.springer.com/book/10.1007/978-0-387-21736-9', kind: 'buy' },
    { label: 'Buy (Amazon)', url: 'https://www.amazon.com/dp/0387402721', kind: 'buy' },
    {
      label: "Author's page (errata, data, R code)",
      url: 'https://www.stat.cmu.edu/~larry/all-of-statistics/',
      kind: 'official',
      note: 'Corrections, data and code. The book itself isn’t here.',
    },
  ],
  groups: [
    { id: 'aos-chapters', title: 'Chapters 1 to 24', note: 'Probability is chapters 1 to 5, inference 6 to 12, and models and methods 13 to 24.', layout: 'grid', items: s110Grid('aos-ch', 1, 24) },
  ],
}

export const PROBSTAT_TRACKS: StudyTrack[] = [
  stat110,
  blitzsteinHwang,
  ross,
  wasserman,
]
